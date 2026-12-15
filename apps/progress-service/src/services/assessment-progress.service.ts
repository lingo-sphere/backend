import { AiWorkflow, AiStage, currentAiTrace, noteAiTeacherPair, measureAiStage } from '@libs/common/src/utils/ai-telemetry.util';
import { estimateToeicScores, normalizeObjectiveScore } from '@libs/common/src/utils/toeic-scoring.util';
import {
  CourseAssessmentSnapshot,
  CourseSkill,
  courseAssessmentSnapshot,
  courseSessionElapsedSeconds,
  courseQuestionAudioUrl,
  meetsCourseMinimumScores,
  objectiveCourseQuestions,
  publicCourseSkillProfile,
  skillTaskScores,
  snapshotSkillTasks,
} from './course-assessment.util';
import { resolveCourseQuestionSkill } from '@libs/common/src/utils/course-question-skill.util';
import { CourseMeasurementService } from './course-measurement.service';
import { CourseAssessmentService } from './course-assessment.service';
// Service quản lý kết quả bài thi thử thách, kiểm tra chương, thi tốt nghiệp và phân tích câu sai.

import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, ForbiddenException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { createHash } from 'crypto';
import {
  ASSESSMENT_BEING_EDITED_MESSAGE,
  getCourseTestEditLock,
  OutboxService,
  RedisService,
} from '@libs/common/src';
import { courseGradeAdjustmentNotification } from '@libs/common/src/utils/course-grade-adjustment.util';
import { courseResultUrl } from '@libs/common/src/utils/course-result-url.util';
import { DiscoveryClientService } from '@libs/config/src';
import { UserCourseProgress, UserCourseProgressModel, ProgressStatus, BaselineSource, FinalTestAttemptRecord } from '@apps/progress-service/src/schemas/user-course-progress.schema';
import { UserModuleProgress, UserModuleProgressModel, UserModuleProgressDocument, ModuleProgressStatus, TestAttemptRecord } from '@apps/progress-service/src/schemas/user-module-progress.schema';
import { SubmitChallengeDto } from '@apps/progress-service/src/dto/submit-challenge.dto';
import { SubmitPostMiniDto } from '@apps/progress-service/src/dto/submit-post-mini.dto';
import { SubmitFinalTestDto } from '@apps/progress-service/src/dto/submit-final-test.dto';
import { ExplainTestMistakesDto, WrongQuestionItemDto, AiExplanationResponse, AiExplanationDetail } from '@apps/progress-service/src/dto/explain-mistakes.dto';
import { CourseMistakeExplanation, CourseMistakeExplanationModel } from '@apps/progress-service/src/schemas/course-mistake-explanation.schema';
import { CourseProgressService } from '@apps/progress-service/src/services/course-progress.service';
import { CourseTestSession, CourseTestSessionModel, CourseTestSessionDocument, CourseSessionStatus } from '@apps/progress-service/src/schemas/course-test-session.schema';
import { ReviewCourseTestSessionDto } from '@apps/progress-service/src/dto/review-course-test-session.dto';
import { StartCourseTestSessionDto } from '@apps/progress-service/src/dto/start-course-test-session.dto';
import { SyncCourseTestAnswersDto } from '@apps/progress-service/src/dto/sync-course-test-answers.dto';

@Injectable()
export class AssessmentProgressService {
  private readonly logger = new Logger(AssessmentProgressService.name);

  constructor(
    @InjectModel(UserCourseProgress.name) private readonly courseProgressModel: UserCourseProgressModel,
    @InjectModel(UserModuleProgress.name) private readonly moduleProgressModel: UserModuleProgressModel,
    @InjectModel(CourseTestSession.name) private readonly sessionModel: CourseTestSessionModel,
    @InjectModel(CourseMistakeExplanation.name) private readonly explanationModel: CourseMistakeExplanationModel,
    private readonly courseProgressService: CourseProgressService,
    private readonly discoveryClientService: DiscoveryClientService,
    private readonly outboxService: OutboxService,
    private readonly assessmentService: CourseAssessmentService,
    private readonly measurements: CourseMeasurementService,
    private readonly redisService: RedisService,
  ) {}

  async getActiveCourseTestSessionsSummary(courseId: string) {
    const now = new Date();
    const activeSessions = await this.sessionModel
      .find({
        course_id: courseId,
        status: CourseSessionStatus.IN_PROGRESS,
        expires_at: { $gt: now },
        isDeleted: { $ne: true },
      })
      .select('module_id test_type user_id')
      .lean()
      .exec();

    let finalActive = 0;
    const modules: Record<string, number> = {};
    for (const s of activeSessions) {
      if (s.test_type === 'final-test' || !s.module_id || s.module_id === 'final') {
        finalActive += 1;
      } else {
        const modKey = String(s.module_id);
        modules[modKey] = (modules[modKey] || 0) + 1;
      }
    }

    return {
      course_id: courseId,
      total_active: activeSessions.length,
      final_active: finalActive,
      modules,
    };
  }

  async getBatchActiveCourseTestSessions(courseIds: string[]) {
    const uniqueIds = Array.from(new Set(courseIds.filter(Boolean)));
    const byCourse: Record<
      string,
      { total_active: number; final_active: number; modules: Record<string, number> }
    > = {};
    if (uniqueIds.length === 0) return { by_course: byCourse };

    const now = new Date();
    const activeSessions = await this.sessionModel
      .find({
        course_id: { $in: uniqueIds },
        status: CourseSessionStatus.IN_PROGRESS,
        expires_at: { $gt: now },
        isDeleted: { $ne: true },
      })
      .select('course_id module_id test_type')
      .lean()
      .exec();

    for (const cid of uniqueIds) {
      byCourse[cid] = { total_active: 0, final_active: 0, modules: {} };
    }
    for (const s of activeSessions) {
      const cid = String(s.course_id);
      if (!byCourse[cid]) {
        byCourse[cid] = { total_active: 0, final_active: 0, modules: {} };
      }
      byCourse[cid].total_active += 1;
      if (s.test_type === 'final-test' || !s.module_id || s.module_id === 'final') {
        byCourse[cid].final_active += 1;
      } else {
        const modKey = String(s.module_id);
        byCourse[cid].modules[modKey] = (byCourse[cid].modules[modKey] || 0) + 1;
      }
    }

    return { by_course: byCourse };
  }

  async getCourseTestSessions(courseId: string) {
    return this.sessionModel.find({ course_id: courseId })
      .select('-raw_questions -interim_answers -assessment_snapshot -result')
      .sort({ started_at: -1 }).lean().exec();
  }

  async getCourseTestSession(courseId: string, sessionId: string) {
    if (!/^[a-f\d]{24}$/i.test(sessionId)) throw new NotFoundException('Không tìm thấy phiên kiểm tra khóa học.');
    const session = await this.sessionModel.findOne({ _id: sessionId, course_id: courseId })
      .select('-assessment_snapshot').lean().exec();
    if (!session) throw new NotFoundException('Không tìm thấy phiên kiểm tra khóa học.');
    return { ...session, toeic_estimate: estimateToeicScores(session.result?.skill_scores) };
  }

  async reviewCourseTestSession(
    courseId: string,
    sessionId: string,
    teacherId: string,
    teacherName: string,
    dto: ReviewCourseTestSessionDto,
  ) {
    if (!/^[a-f\d]{24}$/i.test(sessionId)) throw new NotFoundException('Không tìm thấy phiên kiểm tra khóa học.');
    const session = await this.sessionModel.findOne({ _id: sessionId, course_id: courseId });
    if (!session) throw new NotFoundException('Không tìm thấy phiên kiểm tra khóa học.');

    if (['IN_PROGRESS', 'AWAITING_GRADING', 'FINALIZING'].includes(session.status))
      throw new BadRequestException('Bài chưa có đủ điểm. Hãy chấm Speaking/Writing trong hàng đợi Cần xử lý trước khi phúc khảo kết quả tổng.');

    if (dto.score !== undefined || dto.question_reviews?.length)
      await this.assessmentService.assertSessionReviewOwner(String(session._id), teacherId);

    session.teacher_id = teacherId;
    session.teacher_name = teacherName;
    session.reviewed_at = new Date();
    session.review_revision = (session.review_revision || 0) + 1;

    if (dto.teacher_feedback !== undefined) {
      session.teacher_feedback = dto.teacher_feedback;
    }

    if (Array.isArray(dto.question_reviews)) {
      const existingReviews = session.question_reviews || [];
      const reviewMap = new Map<number, any>();
      for (const r of existingReviews) {
        reviewMap.set(r.question_index, r);
      }
      for (const nr of dto.question_reviews) {
        const prev = reviewMap.get(nr.question_index) || { question_index: nr.question_index };
        reviewMap.set(nr.question_index, {
          ...prev,
          ...nr,
        });
      }
      session.question_reviews = Array.from(reviewMap.values()).sort((a, b) => a.question_index - b.question_index);
    }

    if (typeof dto.score === 'number') {
      session.score = dto.score;
      session.teacher_score = dto.score;
    }
    const snapshot = session.assessment_snapshot as CourseAssessmentSnapshot | undefined;
    const passingScore = snapshot?.passing_score ?? session.passing_score ?? 80;
    const skillScores = (session.result?.skill_scores || undefined) as
      | Partial<Record<CourseSkill, number>>
      | undefined;
    session.is_passed =
      (session.score ?? 0) >= passingScore &&
      meetsCourseMinimumScores(snapshot, skillScores);

    if (session.result && typeof session.result === 'object') {
      session.result = {
        ...session.result,
        score: session.score ?? session.result.score ?? 0,
        ...(session.test_type === 'final-test'
          ? { final_test_score: session.score ?? session.result.final_test_score ?? 0 }
          : {}),
        is_passed: session.is_passed,
        ...(skillScores ? { skill_scores: skillScores } : {}),
      };
      session.markModified('result');
    }

    await session.save();

    await this.syncSessionReviewWithProgress(session);

    const notification = courseGradeAdjustmentNotification({
      _id: session._id, user_id: session.user_id, course_id: session.course_id,
      session_id: String(session._id), ai_score: session.original_auto_result?.score,
    }, session.score ?? 0, session.review_revision, session.teacher_feedback);
    if (notification) await this.outboxService.createEvent('notification_queue', 'COURSE_GRADE_ADJUSTED', notification.payload);

    return { ...session.toObject(), toeic_estimate: estimateToeicScores(session.result?.skill_scores) };
  }

  private async syncSessionReviewWithProgress(session: CourseTestSessionDocument) {
    const { user_id, course_id, module_id, test_type, score, is_passed } = session;
    const finalScore = score ?? 0;

    if (test_type === 'final-test') {
      const courseProgress = await this.courseProgressModel.findOne({ user_id, course_id });
      if (courseProgress) {
        let matched = false;
        if (Array.isArray(courseProgress.final_test_attempts)) {
          for (const attempt of courseProgress.final_test_attempts) {
            if (attempt.attempt_id === String(session._id)) {
              attempt.score = finalScore;
              attempt.is_passed = is_passed ?? false;
              matched = true;
            }
          }
        }
        if (!matched && Array.isArray(courseProgress.final_test_attempts) && courseProgress.final_test_attempts.length > 0) {
          const byCurrent = courseProgress.final_test_attempts.find(
            (attempt) => attempt.attempt_id === courseProgress.final_test_attempt_id,
          );
          if (byCurrent && !session.assessment_snapshot) {
            byCurrent.score = finalScore;
            byCurrent.is_passed = is_passed ?? false;
          } else if (!session.assessment_snapshot) {
            const lastAttempt = courseProgress.final_test_attempts[courseProgress.final_test_attempts.length - 1];
            lastAttempt.score = finalScore;
            lastAttempt.is_passed = is_passed ?? false;
          }
        }

        courseProgress.final_test_score = Math.max(
          0,
          ...(courseProgress.final_test_attempts || []).map((a) => a.score ?? 0),
        );
        const hasPassed = (courseProgress.final_test_attempts || []).some((a) => a.is_passed);
        if (hasPassed) {
          courseProgress.status = ProgressStatus.COMPLETED;
          courseProgress.completed_at = courseProgress.completed_at || new Date();
          courseProgress.progress_percentage = 100;
        }
        courseProgress.growth_chart_data = (courseProgress.growth_chart_data || []).map((point) =>
          point.stage === 'Final Test'
            ? { stage: point.stage, score: finalScore, timestamp: point.timestamp || new Date() }
            : point
        );
        await courseProgress.save();
      }
    } else if (module_id) {
      const moduleProgress = await this.moduleProgressModel.findOne({ user_id, course_id, module_id });
      if (moduleProgress) {
        if (Array.isArray(moduleProgress.attempts)) {
          for (const attempt of moduleProgress.attempts) {
            if (attempt.attempt_id === String(session._id)) {
              attempt.score = finalScore;
              attempt.is_passed = is_passed ?? false;
            }
          }
        }
        const challengeAttempts = (moduleProgress.attempts || []).filter((a) => a.test_type === 'challenge');
        const postMiniAttempts = (moduleProgress.attempts || []).filter((a) => a.test_type === 'post-mini');
        if (test_type === 'challenge') {
          moduleProgress.challenge_score = Math.max(0, ...challengeAttempts.map((a) => a.score ?? 0));
          moduleProgress.is_passed_by_challenge =
            challengeAttempts.some((a) => a.is_passed) ||
            Boolean(is_passed && challengeAttempts.length === 0);
        } else if (test_type === 'post-mini') {
          moduleProgress.post_mini_score = Math.max(0, ...postMiniAttempts.map((a) => a.score ?? 0));
        }

        const passedAny = (moduleProgress.attempts || []).some((a) => a.is_passed);
        if (passedAny) {
          moduleProgress.next_chapter_unlocked_at ||= moduleProgress.completed_at || new Date();
          moduleProgress.status = ModuleProgressStatus.COMPLETED;
          moduleProgress.completed_at = moduleProgress.completed_at || new Date();
          await this.moduleProgressModel.updateOne(
            {
              user_id,
              course_id,
              order_index: moduleProgress.order_index + 1,
              status: ModuleProgressStatus.LOCKED,
            },
            { $set: { status: ModuleProgressStatus.IN_PROGRESS } },
          );
        }
        await moduleProgress.save();
      }
    }
  }

  private async ensureUserEnrolled(userId: string, courseId: string) {
    if (!userId || userId === 'guest_user') {
      throw new ForbiddenException('Vui lòng đăng nhập để thực hiện bài thi.');
    }
    const enrollmentStatus = await this.discoveryClientService.callService<{ is_enrolled?: boolean }>(
      'course-service',
      `/courses/${courseId}/enrollment-status`,
      { timeout: 3000, headers: { 'x-user-id': userId } },
    ).catch(() => null);

    if (enrollmentStatus?.is_enrolled) {
      return true;
    }

    const curriculum = await this.courseProgressService.getCourseCurriculumFromService(courseId, false).catch(() => null);
    const coursePrice = typeof (curriculum as Record<string, unknown>)?.price === 'number'
      ? (curriculum as Record<string, unknown>).price
      : ((curriculum as Record<string, unknown>)?.course as Record<string, unknown>)?.price;

    if (typeof coursePrice === 'number' && coursePrice <= 0) {
      return true;
    }

    throw new ForbiddenException('Bạn chưa đăng ký hoặc mua khóa học này để tham gia bài thi.');
  }

  private gradeTestQuestions(
    rawQuestions: Array<Record<string, unknown>>,
    submittedAnswers: Array<{
      question_index?: number;
      question_id?: string;
      selected_option?: string;
      selected_index?: number;
    }>,
    defaultCategory: string = 'Kiến thức chung',
  ) {
    let correctCount = 0;
    const totalQuestions = rawQuestions.length;
    const wrongs: Array<{
      question_number: number;
      question_text: string;
      user_selected_answer: string;
      correct_answer: string;
      explanation?: string;
      category?: string;
      skill_type?: string;
      domain?: string;
      question_id?: string;
      context_id?: string;
      grammar_knowledge_id?: string;
      exercise_type?: string;
      part_number?: number;
      media_url?: string;
      image_url?: string;
    }> = [];
    const gradedQuestions: Array<{
      question_index: number;
      question_id: string;
      skill_type?: string;
      domain?: string;
      is_correct: boolean;
      selected_index?: number;
      selected_option?: string;
      correct_index: number;
      correct_answer: string;
      explanation: string;
    }> = [];

    rawQuestions.forEach((q, idx) => {
      const submitted = submittedAnswers.find(
        (a) => a.question_index === idx || (a.question_id && a.question_id === String(q._id ?? q.id))
      );
      const options = Array.isArray(q.options) ? (q.options as string[]) : [];
      let isCorrect = false;
      let userSelectedText = '';

      if (submitted) {
        if (typeof submitted.selected_index === 'number' && submitted.selected_index >= 0 && submitted.selected_index < options.length) {
          userSelectedText = options[submitted.selected_index];
        } else if (submitted.selected_option) {
          userSelectedText = submitted.selected_option;
        }
      }

      const qCorrect = String(q.correct_answer || '').trim();
      const qCorrectUpper = qCorrect.toUpperCase();
      const optIndex = submitted?.selected_index;

      let correctIndex = -1;
      if (qCorrectUpper === 'A') correctIndex = 0;
      else if (qCorrectUpper === 'B') correctIndex = 1;
      else if (qCorrectUpper === 'C') correctIndex = 2;
      else if (qCorrectUpper === 'D') correctIndex = 3;
      else {
        const parsed = parseInt(qCorrect, 10);
        if (!isNaN(parsed) && parsed >= 0 && parsed < options.length) {
          correctIndex = parsed;
        } else {
          const matchIdx = options.findIndex((opt) => opt.trim().toLowerCase() === qCorrect.toLowerCase());
          if (matchIdx !== -1) {
            correctIndex = matchIdx;
          }
        }
      }

      if (userSelectedText && userSelectedText.toLowerCase() === qCorrect.toLowerCase()) {
        isCorrect = true;
      } else if (typeof optIndex === 'number' && correctIndex !== -1 && optIndex === correctIndex) {
        isCorrect = true;
      } else if (
        (qCorrectUpper === 'A' && optIndex === 0) ||
        (qCorrectUpper === 'B' && optIndex === 1) ||
        (qCorrectUpper === 'C' && optIndex === 2) ||
        (qCorrectUpper === 'D' && optIndex === 3)
      ) {
        isCorrect = true;
      } else if (typeof optIndex === 'number' && options[optIndex] && options[optIndex].toLowerCase() === qCorrect.toLowerCase()) {
        isCorrect = true;
      }

      if (isCorrect && correctIndex === -1 && typeof optIndex === 'number') {
        correctIndex = optIndex;
      }

      const skill = resolveCourseQuestionSkill(q);
      gradedQuestions.push({
        skill_type: skill, domain: skill,
        question_index: idx,
        question_id: String(q._id ?? q.id ?? idx),
        is_correct: isCorrect,
        selected_index: optIndex,
        selected_option: userSelectedText,
        correct_index: correctIndex,
        correct_answer: qCorrect,
        explanation: typeof q.explanation === 'string' ? q.explanation : '',
      });

      if (isCorrect) {
        correctCount++;
      } else {
        wrongs.push({
          skill_type: skill, domain: skill,
          question_id: String(q._id ?? q.id ?? idx),
          context_id: typeof q.context_id === 'string' ? q.context_id : undefined,
          grammar_knowledge_id: typeof q.grammar_knowledge_id === 'string' ? q.grammar_knowledge_id : undefined,
          exercise_type: typeof q.exercise_type === 'string' && q.exercise_type.trim() ? q.exercise_type : (typeof q.part_number === 'number' && Number.isInteger(q.part_number) && q.part_number >= 1 && q.part_number <= 7 ? `PART_${q.part_number}` : undefined),
          part_number: typeof q.part_number === 'number' ? q.part_number : undefined,
          media_url: typeof q.media_url === 'string' ? q.media_url : undefined,
          image_url: typeof q.image_url === 'string' ? q.image_url : undefined,
          question_number: idx + 1,
          question_text: String(q.question_text || `Câu hỏi ${idx + 1}`),
          user_selected_answer: userSelectedText || 'Chưa làm',
          correct_answer: qCorrect,
          explanation: typeof q.explanation === 'string' ? q.explanation : '',
          category: defaultCategory,
        });
      }
    });

    const calculatedScore = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 100;

    return {
      correctCount,
      totalQuestions,
      calculatedScore,
      wrongs,
      gradedQuestions,
    };
  }

  @AiWorkflow('COURSE', 'MIXED', 'RULE_GRADING', a => ({ user_id: a[0], exercise_id: a[1] }))
  async submitModuleChallenge(userId: string, courseId: string, moduleId: string, dto: SubmitChallengeDto) {
    const targetId = await this.courseProgressService.resolveCourseIdForUser(userId, courseId);
    await this.ensureUserEnrolled(userId, targetId);
    if (!dto.session_id) {
      const curriculum = await this.courseProgressService.getCourseCurriculumFromService(targetId, false);
      const snapshot = courseAssessmentSnapshot(curriculum as any, moduleId, 'challenge');
      if (snapshot.required.length === 4) throw new ForbiddenException('Bài thi 4 kỹ năng cần phiên thi hợp lệ. Vui lòng mở lại bài kiểm tra.');
      return this.submitModuleChallengeInternal(userId, targetId, moduleId, dto);
    }
    return this.finalizeAndSyncMistakes(() =>
      this.assessmentService.finalize(userId, targetId, moduleId, 'challenge', dto,
        (questions, answers) => this.gradeTestQuestions(questions, answers),
        data => this.submitModuleChallengeInternal(userId, targetId, moduleId, data)),
    );
  }

  private async submitModuleChallengeInternal(userId: string, courseId: string, moduleId: string, dto: SubmitChallengeDto & { assessment?: any }) {
    const targetCourseId = await this.courseProgressService.resolveCourseIdForUser(userId, courseId);
    await this.ensureUserEnrolled(userId, targetCourseId);
    const { challenge_attempt_id, order_index } = dto;
    const attemptId = challenge_attempt_id || `att_ch_${Date.now()}`;
    const orderIdx = order_index && order_index > 0 ? Number(order_index) : 1;

    const curriculum = await this.courseProgressService.getCourseCurriculumFromService(targetCourseId, false);
    const allModules = (curriculum?.curriculum || curriculum?.modules || []) as Array<Record<string, unknown>>;
    const targetMod = allModules.find(
      (m) => String(m._id) === String(moduleId) || Number(m.order_index) === orderIdx
    );
    const rawQuestions = objectiveCourseQuestions((dto.assessment?.snapshot.questions || targetMod?.challenge_questions || []) as Array<Record<string, unknown>>);
    const submittedAnswers = Array.isArray(dto.answers) ? dto.answers : [];

    let score = typeof dto.score === 'number' ? dto.score : 0;
    let correctCount = dto.correct_count || 0;
    let totalQuestions = dto.total_questions || rawQuestions.length;
    let wrongsList: Array<{ question_number: number; question_text: string; user_selected_answer: string; correct_answer: string; explanation?: string; category?: string }> = [];
    let gradedQuestionsList: Array<{
      question_index: number;
      question_id: string;
      skill_type?: string;
      domain?: string;
      is_correct: boolean;
      selected_index?: number;
      selected_option?: string;
      correct_index: number;
      correct_answer: string;
      explanation: string;
    }> = [];

    if (rawQuestions.length > 0) {
      const grading = dto.assessment?.grading || this.gradeTestQuestions(rawQuestions, submittedAnswers, (targetMod?.title as string) || 'Thử thách');
      score = grading.calculatedScore;
      correctCount = grading.correctCount;
      totalQuestions = grading.totalQuestions;
      wrongsList = grading.wrongs;
      gradedQuestionsList = grading.gradedQuestions;
    }

    if (dto.assessment) score = dto.assessment.score;

    let moduleProgress = await this.moduleProgressModel.findOne({
      user_id: userId,
      course_id: targetCourseId,
      $or: [
        { module_id: moduleId },
        { order_index: orderIdx },
      ],
    });

    if (!moduleProgress) {
      moduleProgress = await this.moduleProgressModel.create({
        user_id: userId,
        course_id: targetCourseId,
        module_id: moduleId,
        order_index: orderIdx,
        status: ModuleProgressStatus.IN_PROGRESS,
      });
    } else {
      moduleProgress.module_id = moduleId;
      moduleProgress.order_index = orderIdx;
    }

    const alreadyRecorded = (moduleProgress.attempts || []).some(item => item.attempt_id === attemptId);
    const wasAlreadyPassed = Boolean(
      moduleProgress.is_passed_by_challenge ||
      moduleProgress.status === ModuleProgressStatus.COMPLETED ||
      moduleProgress.status === ModuleProgressStatus.SKIPPED_BY_CHALLENGE
    );

    const minPassingScore = dto.assessment?.snapshot.passing_score ?? Number(targetMod?.challenge_passing_score ?? 80);
    const isPassed = dto.assessment?.is_passed ?? (score >= minPassingScore);

    moduleProgress.challenge_attempt_id = attemptId;
    moduleProgress.challenge_score = Math.max(moduleProgress.challenge_score || 0, score);
    moduleProgress.challenge_taken = true;
    if (isPassed || wasAlreadyPassed) {
      moduleProgress.is_passed_by_challenge = true;
    }

    const challengeAttempt: TestAttemptRecord = {
      passing_score: minPassingScore,
      attempt_id: attemptId,
      test_type: 'challenge',
      score,
      correct_count: correctCount,
      total_questions: totalQuestions,
      is_passed: isPassed,
      submitted_at: new Date(),
      answers: submittedAnswers,
      graded_questions: gradedQuestionsList,
      skill_scores: dto.assessment?.skill_scores,
      grading_version: dto.assessment?.snapshot.version,
    };
    moduleProgress.attempts = [...(moduleProgress.attempts || []).filter(item => item.attempt_id !== attemptId), challengeAttempt];

    if (isPassed) {
      moduleProgress.status = ModuleProgressStatus.COMPLETED;
      moduleProgress.next_chapter_unlocked_at ||= new Date();
      moduleProgress.completed_at = moduleProgress.completed_at || new Date();
      await moduleProgress.save();

      const nextOrder = moduleProgress.order_index + 1;
      const curriculum = await this.courseProgressService.getCourseCurriculumFromService(targetCourseId);
      const totalModules = curriculum?.total_modules || 3;

      if (nextOrder <= totalModules) {
        let nextModule = await this.moduleProgressModel.findOne({
          user_id: userId,
          course_id: targetCourseId,
          order_index: nextOrder,
        });
        if (nextModule) {
          if (nextModule.status === ModuleProgressStatus.LOCKED) {
            nextModule.status = ModuleProgressStatus.IN_PROGRESS;
            await nextModule.save();
          }
        } else {
          const matchedMod = (curriculum?.curriculum as Array<Record<string, unknown>> | undefined)?.find(
            (m: Record<string, unknown>) => Number(m.order_index) === nextOrder
          );
          await this.moduleProgressModel.create({
            user_id: userId,
            course_id: targetCourseId,
            module_id: matchedMod?._id?.toString() || `mod_${targetCourseId}_${nextOrder}`,
            order_index: nextOrder,
            status: ModuleProgressStatus.IN_PROGRESS,
          });
        }
      } else {
        await this.moduleProgressModel.deleteMany({
          user_id: userId,
          course_id: targetCourseId,
          order_index: { $gt: totalModules },
        });
      }

      await this.checkAndUnlockChapterIfRetestPassed(userId, targetCourseId, moduleProgress.order_index);

      const courseProgress = await this.courseProgressModel.findOne({ user_id: userId, course_id: targetCourseId });
      if (courseProgress && !wasAlreadyPassed) {
        courseProgress.completed_modules_count += 1;
        courseProgress.last_accessed_at = new Date();
        await courseProgress.save();
      }

      if (!alreadyRecorded) await this.outboxService.createEvent('user_queue', 'CHALLENGE_TEST_PASSED', {
        event_id: `challenge:${userId}:${targetCourseId}:${moduleId}:${Date.now()}`,
        event: 'CHALLENGE_TEST_PASSED',
        user_id: userId,
        course_id: targetCourseId,
        module_id: moduleId,
        timestamp: new Date().toISOString(),
      });

      this.logger.log(`Học viên [${userId}] đã pass Challenge Test Chương [${moduleId}] với ${score} điểm -> Mở khóa chương tiếp theo thành công!`);

      await this.sessionModel.updateMany(
        {
          user_id: userId,
          course_id: targetCourseId,
          module_id: moduleId,
          status: CourseSessionStatus.IN_PROGRESS,
        },
        {
          status: CourseSessionStatus.SUBMITTED,
          submitted_at: new Date(),
          score,
          is_passed: true,
        },
      );

      return {
        is_passed: true,
        score,
        highest_score: moduleProgress.challenge_score,
        passing_score: minPassingScore,
        correct_count: correctCount,
        total_questions: totalQuestions,
        wrong_questions: wrongsList,
        graded_questions: gradedQuestionsList,
        status: moduleProgress.status,
        attempts: moduleProgress.attempts || [],
        message: 'Chúc mừng! Bạn đã vượt qua bài Test Thử Thách và mở khóa chương tiếp theo!',
      };
    } else {
      if (!wasAlreadyPassed) {
        moduleProgress.status = ModuleProgressStatus.IN_PROGRESS;
      }
      await moduleProgress.save();

      this.logger.log(`Học viên [${userId}] làm bài Challenge Test Chương [${moduleId}] chưa đạt: ${score} điểm -> Chương sau vẫn bị khóa.`);

      await this.sessionModel.updateMany(
        {
          user_id: userId,
          course_id: targetCourseId,
          module_id: moduleId,
          status: CourseSessionStatus.IN_PROGRESS,
        },
        {
          status: CourseSessionStatus.SUBMITTED,
          submitted_at: new Date(),
          score,
          is_passed: false,
        },
      );

      return {
        is_passed: false,
        score,
        highest_score: moduleProgress.challenge_score,
        passing_score: minPassingScore,
        correct_count: correctCount,
        total_questions: totalQuestions,
        wrong_questions: wrongsList,
        graded_questions: gradedQuestionsList,
        status: moduleProgress.status,
        attempts: moduleProgress.attempts || [],
        message: `Bạn đạt ${score}/${minPassingScore} điểm. Cần tối thiểu ${minPassingScore}% để vượt qua chương này và mở khóa chương tiếp theo. Vui lòng xem lại kiến thức và thử sức lại nhé!`,
      };
    }
  }

  @AiWorkflow('COURSE', 'MIXED', 'RULE_GRADING', a => ({ user_id: a[0], exercise_id: a[1] }))
  async submitModulePostMini(userId: string, courseId: string, moduleId: string, dto: SubmitPostMiniDto) {
    const targetId = await this.courseProgressService.resolveCourseIdForUser(userId, courseId);
    await this.ensureUserEnrolled(userId, targetId);
    if (!dto.session_id) {
      const curriculum = await this.courseProgressService.getCourseCurriculumFromService(targetId, false);
      const snapshot = courseAssessmentSnapshot(curriculum as any, moduleId, 'post-mini');
      if (snapshot.required.length === 4) throw new ForbiddenException('Bài thi 4 kỹ năng cần phiên thi hợp lệ. Vui lòng mở lại bài kiểm tra.');
      return this.submitModulePostMiniInternal(userId, targetId, moduleId, dto);
    }
    return this.finalizeAndSyncMistakes(() =>
      this.assessmentService.finalize(userId, targetId, moduleId, 'post-mini', dto,
        (questions, answers) => this.gradeTestQuestions(questions, answers),
        data => this.submitModulePostMiniInternal(userId, targetId, moduleId, data)),
    );
  }

  private async submitModulePostMiniInternal(userId: string, courseId: string, moduleId: string, dto: SubmitPostMiniDto & { assessment?: any }) {
    const targetCourseId = await this.courseProgressService.resolveCourseIdForUser(userId, courseId);
    await this.ensureUserEnrolled(userId, targetCourseId);
    const { post_mini_attempt_id, order_index } = dto;
    const attemptId = post_mini_attempt_id || `att_pm_${Date.now()}`;
    const orderIdx = order_index && order_index > 0 ? Number(order_index) : 1;

    const curriculum = await this.courseProgressService.getCourseCurriculumFromService(targetCourseId, false);
    const allModules = (curriculum?.curriculum || curriculum?.modules || []) as Array<Record<string, unknown>>;
    const targetMod = allModules.find(
      (m) => String(m._id) === String(moduleId) || Number(m.order_index) === orderIdx
    );
    const rawQuestions = objectiveCourseQuestions((dto.assessment?.snapshot.questions || targetMod?.post_mini_questions || []) as Array<Record<string, unknown>>);
    const submittedAnswers = Array.isArray(dto.answers) ? dto.answers : [];

    let score = typeof dto.score === 'number' ? dto.score : 0;
    let correctCount = dto.correct_count || 0;
    let totalQuestions = dto.total_questions || rawQuestions.length;
    let wrongsList: Array<{ question_number: number; question_text: string; user_selected_answer: string; correct_answer: string; explanation?: string; category?: string }> = [];
    let gradedQuestionsList: Array<{
      question_index: number;
      question_id: string;
      skill_type?: string;
      domain?: string;
      is_correct: boolean;
      selected_index?: number;
      selected_option?: string;
      correct_index: number;
      correct_answer: string;
      explanation: string;
    }> = [];

    if (rawQuestions.length > 0) {
      const grading = dto.assessment?.grading || this.gradeTestQuestions(rawQuestions, submittedAnswers, (targetMod?.title as string) || 'Kiểm tra cuối chương');
      score = grading.calculatedScore;
      correctCount = grading.correctCount;
      totalQuestions = grading.totalQuestions;
      wrongsList = grading.wrongs;
      gradedQuestionsList = grading.gradedQuestions;
    }

    if (dto.assessment) score = dto.assessment.score;

    let moduleProgress = await this.moduleProgressModel.findOne({
      user_id: userId,
      course_id: targetCourseId,
      $or: [
        { module_id: moduleId },
        { order_index: orderIdx },
      ],
    });

    if (!moduleProgress) {
      moduleProgress = await this.moduleProgressModel.create({
        user_id: userId,
        course_id: targetCourseId,
        module_id: moduleId,
        order_index: orderIdx,
        status: ModuleProgressStatus.IN_PROGRESS,
      });
    } else {
      moduleProgress.module_id = moduleId;
      moduleProgress.order_index = orderIdx;
    }

    const alreadyRecorded = (moduleProgress.attempts || []).some(item => item.attempt_id === attemptId);
    const postMiniPassingScore = dto.assessment?.snapshot.passing_score ?? Number(targetMod?.post_mini_passing_score ?? 60);
    const isPassed = dto.assessment?.is_passed ?? (score >= postMiniPassingScore);
    const previousBest = moduleProgress.post_mini_score || 0;
    const effectiveScore = Math.max(previousBest, score);

    moduleProgress.post_mini_attempt_id = attemptId;
    moduleProgress.post_mini_score = effectiveScore;
    if (isPassed) {
      moduleProgress.next_chapter_unlocked_at ||= new Date();
      moduleProgress.status = ModuleProgressStatus.COMPLETED;
      moduleProgress.completed_at = moduleProgress.completed_at || new Date();
    }

    const postMiniAttempt: TestAttemptRecord = {
      passing_score: postMiniPassingScore,
      attempt_id: attemptId,
      test_type: 'post-mini',
      score,
      correct_count: correctCount,
      total_questions: totalQuestions,
      is_passed: isPassed,
      submitted_at: new Date(),
      answers: submittedAnswers,
      graded_questions: gradedQuestionsList,
      skill_scores: dto.assessment?.skill_scores,
      grading_version: dto.assessment?.snapshot.version,
    };
    moduleProgress.attempts = [...(moduleProgress.attempts || []).filter(item => item.attempt_id !== attemptId), postMiniAttempt];

    const courseProgress = await this.courseProgressModel.findOne({ user_id: userId, course_id: targetCourseId });

    if (moduleProgress.order_index === 1 && courseProgress && !courseProgress.is_baseline_established) {
      courseProgress.baseline_source = BaselineSource.POST_MINI_CH1;
      courseProgress.baseline_score = score;
      courseProgress.is_baseline_established = true;
      courseProgress.baseline_evidence = { kind: 'FIRST_CHECKPOINT', scale: 'COURSE_INTERNAL_100',
        score, attempt_id: attemptId, recorded_at: new Date() };
    }
    moduleProgress.progression_comparison = {
      previous_stage: 'Xem báo cáo đo tiến bộ', previous_score: 0, current_score: score,
      score_diff: 0, percentage_improvement: 0,
      comparison_note: 'Điểm nội bộ của chặng này. Chỉ so sánh tiến bộ khi hai bài có cùng nhóm tương đương; không quy đổi trực tiếp thành điểm TOEIC.',
    };

    await moduleProgress.save();

    let nextModule: UserModuleProgressDocument | null = null;
    if (isPassed) {
      await this.checkAndUnlockChapterIfRetestPassed(userId, targetCourseId, moduleProgress.order_index);
      const nextOrder = moduleProgress.order_index + 1;
      const curriculum = await this.courseProgressService.getCourseCurriculumFromService(targetCourseId);
      const totalModules = curriculum?.total_modules || 3;

      if (nextOrder <= totalModules) {
        nextModule = await this.moduleProgressModel.findOne({
          user_id: userId,
          course_id: targetCourseId,
          order_index: nextOrder,
        });
        if (nextModule) {
          if (nextModule.status === ModuleProgressStatus.LOCKED) {
            nextModule.status = ModuleProgressStatus.IN_PROGRESS;
            await nextModule.save();
          }
        } else {
          const matchedMod = (curriculum?.curriculum as Array<Record<string, unknown>> | undefined)?.find(
            (m: Record<string, unknown>) => Number(m.order_index) === nextOrder
          );
          nextModule = await this.moduleProgressModel.create({
            user_id: userId,
            course_id: targetCourseId,
            module_id: matchedMod?._id?.toString() || `mod_${targetCourseId}_${nextOrder}`,
            order_index: nextOrder,
            status: ModuleProgressStatus.IN_PROGRESS,
          });
        }
      } else {
        await this.moduleProgressModel.deleteMany({
          user_id: userId,
          course_id: targetCourseId,
          order_index: { $gt: totalModules },
        });
      }
    }

    if (courseProgress) {
      courseProgress.completed_modules_count = Math.max(courseProgress.completed_modules_count || 0, moduleProgress.order_index);
      const chartPoint = {
        stage: `Chương ${moduleProgress.order_index}`,
        score,
        timestamp: new Date(),
      };
      courseProgress.growth_chart_data = [
        ...courseProgress.growth_chart_data.filter(p => p.stage !== chartPoint.stage),
        chartPoint,
      ];
      courseProgress.last_accessed_at = new Date();
      await courseProgress.save();
    }

    if (!alreadyRecorded) await this.outboxService.createEvent('user_queue', 'POST_MINI_TEST_COMPLETED', {
      event_id: `post_mini_test:${userId}:${targetCourseId}:${moduleId}:${Date.now()}`,
      event: 'POST_MINI_TEST_COMPLETED',
      user_id: userId,
      course_id: targetCourseId,
      module_id: moduleId,
      score,
      timestamp: new Date().toISOString(),
    });

    return {
      message: 'Hoàn thành bài kiểm tra cuối chương thành công',
      module_id: moduleId,
      score,
      highest_score: effectiveScore,
      passing_score: postMiniPassingScore,
      is_new_high_score: score > previousBest,
      correct_count: correctCount,
      total_questions: totalQuestions,
      is_passed: isPassed,
      wrong_questions: wrongsList,
      graded_questions: gradedQuestionsList,
      attempts: moduleProgress.attempts || [],
      progression_comparison: moduleProgress.progression_comparison,
      next_module_unlocked: nextModule ? nextModule.module_id : null,
    };
  }

  @AiWorkflow('COURSE', 'MIXED', 'RULE_GRADING', a => ({ user_id: a[0], exercise_id: a[1] }))
  async submitCourseFinalTest(userId: string, courseId: string, dto: SubmitFinalTestDto) {
    const targetId = await this.courseProgressService.resolveCourseIdForUser(userId, courseId);
    await this.ensureUserEnrolled(userId, targetId);
    if (!dto.session_id) {
      const curriculum = await this.courseProgressService.getCourseCurriculumFromService(targetId, false);
      const snapshot = courseAssessmentSnapshot(curriculum as any, 'final', 'final-test');
      if (snapshot.required.length === 4) throw new ForbiddenException('Bài thi 4 kỹ năng cần phiên thi hợp lệ. Vui lòng mở lại bài kiểm tra.');
      return this.submitCourseFinalTestInternal(userId, targetId, dto);
    }
    return this.finalizeAndSyncMistakes(() =>
      this.assessmentService.finalize(userId, targetId, 'final', 'final-test', dto,
        (questions, answers) => this.gradeTestQuestions(questions, answers),
        data => this.submitCourseFinalTestInternal(userId, targetId, data)),
    );
  }

  private async submitCourseFinalTestInternal(userId: string, courseId: string, dto: SubmitFinalTestDto & { assessment?: any }) {
    const targetCourseId = await this.courseProgressService.resolveCourseIdForUser(userId, courseId);
    await this.ensureUserEnrolled(userId, targetCourseId);
    const { final_test_attempt_id } = dto;
    const curriculum = await this.courseProgressService.getCourseCurriculumFromService(targetCourseId, false);
    const rawQuestions = objectiveCourseQuestions((dto.assessment?.snapshot.questions || (curriculum as Record<string, unknown>)?.final_test_questions ||
      ((curriculum as Record<string, unknown>)?.course as Record<string, unknown>)?.final_test_questions ||
      []) as Array<Record<string, unknown>>);
    const submittedAnswers = Array.isArray(dto.answers) ? dto.answers : [];

    const passingScoreRaw = dto.assessment?.snapshot.passing_score ?? (curriculum as Record<string, unknown>)?.final_test_passing_score ??
      ((curriculum as Record<string, unknown>)?.course as Record<string, unknown>)?.final_test_passing_score;
    const passingScore = typeof passingScoreRaw === 'number' ? passingScoreRaw : 70;

    let score = typeof dto.score === 'number' ? dto.score : 0;
    let correctCount = dto.correct_count || 0;
    let totalQuestions = dto.total_questions || rawQuestions.length;
    let wrongsList: Array<{ question_number: number; question_text: string; user_selected_answer: string; correct_answer: string; explanation?: string; category?: string }> = [];
    let gradedQuestionsList: Array<{
      question_index: number;
      question_id: string;
      skill_type?: string;
      domain?: string;
      is_correct: boolean;
      selected_index?: number;
      selected_option?: string;
      correct_index: number;
      correct_answer: string;
      explanation: string;
    }> = [];

    if (rawQuestions.length > 0) {
      const grading = dto.assessment?.grading || this.gradeTestQuestions(rawQuestions, submittedAnswers, 'Bài thi tốt nghiệp khóa học (Final Test)');
      score = grading.calculatedScore;
      correctCount = grading.correctCount;
      totalQuestions = grading.totalQuestions;
      wrongsList = grading.wrongs;
      gradedQuestionsList = grading.gradedQuestions;
    }

    if (dto.assessment) score = dto.assessment.score;
    const isPassed = dto.assessment?.is_passed ?? (score >= passingScore);

    let courseProgress = await this.courseProgressModel.findOne({ user_id: userId, course_id: targetCourseId });
    if (!courseProgress) {
      const totalLessons = curriculum?.total_lessons || 5;
      const totalModules = curriculum?.total_modules || 3;
      courseProgress = await this.courseProgressModel.create({
        user_id: userId,
        course_id: targetCourseId,
        total_lessons_count: totalLessons,
        total_modules_count: totalModules,
        completed_lessons_count: 0,
        completed_modules_count: 0,
        status: ProgressStatus.IN_PROGRESS,
      });
    } else {
      if (courseProgress.total_lessons_count <= 1 || courseProgress.total_modules_count <= 1) {
        if (curriculum?.total_lessons) courseProgress.total_lessons_count = curriculum.total_lessons;
        if (curriculum?.total_modules) courseProgress.total_modules_count = curriculum.total_modules;
      }
    }

    const alreadyRecorded = (courseProgress.final_test_attempts || []).some(item => item.attempt_id === final_test_attempt_id);
    const prevBestFinal = courseProgress.final_test_score || 0;
    const effectiveFinalScore = Math.max(prevBestFinal, score);

    courseProgress.final_test_attempt_id = final_test_attempt_id || `att_fin_${Date.now()}`;
    courseProgress.final_test_score = effectiveFinalScore;

    if (isPassed) {
      courseProgress.status = ProgressStatus.COMPLETED;
      courseProgress.completed_at = courseProgress.completed_at || new Date();
      courseProgress.progress_percentage = 100;
    }

    // Cross-scale arithmetic is replaced by the typed measurement report.
    courseProgress.total_score_growth = null;
    courseProgress.total_growth_percentage = null;

    const finalChartPoint = {
      stage: 'Final Test',
      score,
      timestamp: new Date(),
    };
    courseProgress.growth_chart_data = [
      ...courseProgress.growth_chart_data.filter(p => p.stage !== 'Final Test'),
      finalChartPoint,
    ];

    const finalAttempt: FinalTestAttemptRecord = {
      passing_score: passingScore,
      attempt_id: courseProgress.final_test_attempt_id,
      score,
      correct_count: correctCount,
      total_questions: totalQuestions,
      is_passed: isPassed,
      submitted_at: new Date(),
      answers: submittedAnswers,
      graded_questions: gradedQuestionsList,
      skill_scores: dto.assessment?.skill_scores,
      grading_version: dto.assessment?.snapshot.version,
    };
    courseProgress.final_test_attempts = [
      ...(courseProgress.final_test_attempts || []).filter(item => item.attempt_id !== courseProgress.final_test_attempt_id),
      finalAttempt,
    ];

    await courseProgress.save();

    if (isPassed) {
      if (!alreadyRecorded) await this.outboxService.createEvent('user_queue', 'COURSE_COMPLETED', {
        event_id: `course_completed:${userId}:${targetCourseId}:${Date.now()}`,
        event: 'COURSE_COMPLETED',
        user_id: userId,
        course_id: targetCourseId,
        final_score: score,
        timestamp: new Date().toISOString(),
      });
      this.logger.log(`Học viên [${userId}] đã TỐT NGHIỆP khóa học [${targetCourseId}] với Final Score: ${score}`);
    } else {
      this.logger.log(`Học viên [${userId}] làm bài Final Test khóa học [${targetCourseId}] chưa đạt: ${score}/${passingScore}`);
    }

    await this.sessionModel.updateMany(
      {
        user_id: userId,
        course_id: targetCourseId,
        test_type: 'final-test',
        status: CourseSessionStatus.IN_PROGRESS,
      },
      {
        status: CourseSessionStatus.SUBMITTED,
        submitted_at: new Date(),
        score,
        is_passed: isPassed,
      },
    );

    return {
      message: isPassed
        ? 'Chúc mừng bạn đã hoàn thành toàn bộ khóa học!'
        : `Bạn đạt ${score}/${passingScore} điểm. Cần tối thiểu ${passingScore}% để tốt nghiệp khóa học.`,
      course_id: targetCourseId,
      final_test_score: score,
      highest_score: effectiveFinalScore,
      is_new_high_score: score > prevBestFinal,
      is_passed: isPassed,
      passing_score: passingScore,
      correct_count: correctCount,
      total_questions: totalQuestions,
      wrong_questions: wrongsList,
      graded_questions: gradedQuestionsList,
      final_test_attempts: courseProgress.final_test_attempts || [],
      baseline_score: courseProgress.baseline_score,
      total_score_growth: courseProgress.total_score_growth,
      total_growth_percentage: courseProgress.total_growth_percentage,
      growth_chart_data: courseProgress.growth_chart_data,
      status: courseProgress.status,
    };
  }

  /**
   * Giải thích câu sai: lấy lời giải thích đã lưu trong DB trước, chỉ gọi AI cho những câu chưa có,
   * rồi lưu kết quả AI lại để học viên sau sai cùng câu + cùng đáp án được dùng lại (tiết kiệm token AI).
   */
  async explainTestMistakes(userId: string, courseId: string, dto: ExplainTestMistakesDto): Promise<AiExplanationResponse> {
    const { test_title, test_type, wrong_questions } = dto || {};
    const safeWrongQuestions = (Array.isArray(wrong_questions) ? wrong_questions : []).map((q, idx) => ({
      ...q,
      question_number: q.question_number !== undefined ? q.question_number : idx + 1,
    }));
    if (safeWrongQuestions.length === 0) return { explanations: [] };

    const keys = safeWrongQuestions.map((q) => this.buildMistakeCacheKey(q));
    let cachedDocs: CourseMistakeExplanation[] = [];
    try {
      cachedDocs = await this.explanationModel
        .find({ cache_key: { $in: [...new Set(keys)] } })
        .lean<CourseMistakeExplanation[]>()
        .exec();
    } catch (err: unknown) {
      this.logger.warn(`Không đọc được cache giải thích câu sai: ${err instanceof Error ? err.message : String(err)}`);
    }
    const cachedByKey = new Map<string, CourseMistakeExplanation>(cachedDocs.map((doc) => [doc.cache_key, doc]));

    const missingIdx = safeWrongQuestions.map((_, i) => i).filter((i) => !cachedByKey.has(keys[i]));
    // Các câu trùng nhau trong cùng một bài chỉ cần hỏi AI một lần
    const missingUnique = missingIdx.filter((i, pos) => missingIdx.findIndex((j) => keys[j] === keys[i]) === pos);

    let aiResult: AiExplanationResponse | null = null;
    const aiByKey = new Map<string, AiExplanationDetail>();
    if (missingUnique.length > 0) {
      const missingQuestions = missingUnique.map((i) => safeWrongQuestions[i]);
      aiResult = await this.requestAiExplanations(userId, courseId, {
        test_title: test_title || `Bài kiểm tra khóa học ${courseId}`,
        test_type: test_type || 'POST_MINI_TEST',
        wrong_questions: missingQuestions,
      });

      if (aiResult && Array.isArray(aiResult.explanations)) {
        missingQuestions.forEach((q, pos) => {
          const detail =
            aiResult!.explanations!.find((e) => e && e.question_number === q.question_number) ||
            aiResult!.explanations![pos];
          if (detail && this.isUsableExplanation(detail)) aiByKey.set(keys[missingUnique[pos]], detail);
        });
        await this.saveMistakeExplanations(courseId, missingUnique, safeWrongQuestions, keys, aiByKey);
      }
    }

    const cachedHitKeys = new Set<string>();
    const explanations: AiExplanationDetail[] = [];
    const unresolved: Array<{ q: WrongQuestionItemDto; idx: number }> = [];
    safeWrongQuestions.forEach((q, i) => {
      const cached = cachedByKey.get(keys[i]);
      const fromAi = aiByKey.get(keys[i]);
      const source = cached || fromAi;
      if (!source) {
        unresolved.push({ q, idx: i });
        explanations.push(this.fallbackExplanation(q, i));
        return;
      }
      if (cached) cachedHitKeys.add(keys[i]);
      explanations.push({
        question_number: q.question_number,
        question_text: q.question_text,
        user_selected: q.user_selected_answer,
        correct_answer: q.correct_answer,
        why_wrong: source.why_wrong,
        why_correct: source.why_correct,
        trap_identified: source.trap_identified || undefined,
        recommended_topic: source.recommended_topic || undefined,
        study_focus: source.study_focus || undefined,
        from_cache: Boolean(cached),
      });
    });

    if (cachedHitKeys.size > 0) {
      void this.explanationModel
        .updateMany({ cache_key: { $in: [...cachedHitKeys] } }, { $inc: { hit_count: 1 }, $set: { last_used_at: new Date() } })
        .exec()
        .catch(() => undefined);
    }

    if (unresolved.length === safeWrongQuestions.length) {
      return this.fallbackExplanationResponse(safeWrongQuestions);
    }

    return {
      summary: aiResult?.summary,
      overall_advice: aiResult?.overall_advice || this.buildAdviceFromTopics(explanations),
      explanations,
      cached_count: explanations.filter((e) => e.from_cache).length,
    };
  }

  @AiWorkflow('COURSE', 'MIXED', 'EXPLANATION', a => ({ user_id: a[0], exercise_id: a[1] }))
  private async requestAiExplanations(
    userId: string,
    _courseId: string,
    body: { test_title: string; test_type: string; wrong_questions: WrongQuestionItemDto[] },
  ): Promise<AiExplanationResponse | null> {
    try {
      const res = await this.discoveryClientService.callService<AiExplanationResponse>(
        'ai-service',
        `/ai/evaluations/explain-test-errors/${userId}`,
        { method: 'POST', body, timeout: 45000 },
      );
      if (res && Array.isArray(res.explanations) && res.explanations.length > 0) return res;
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : 'Lỗi không xác định';
      this.logger.warn(`Không thể kết nối AI Service để giải thích câu sai: ${errorMessage}`);
    }
    return null;
  }

  /** Chuẩn hóa để cùng một câu hỏi ở các bài/test khác nhau vẫn trùng khóa (bỏ tiền tố "[POST-MINI ...] Câu 2:"). */
  private normalizeMistakeText(value: unknown): string {
    return String(value ?? '')
      .normalize('NFC')
      .replace(/^\s*\[[^\]]*\]\s*/u, '')
      .replace(/^\s*(câu|question|q)\s*\d+\s*[:.)-]\s*/iu, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  /**
   * Ưu tiên khóa theo question_id thật (ObjectId) để tránh nhầm giữa các câu cùng nội dung chung chung
   * (vd. "What is the purpose of the email?") nhưng thuộc đoạn văn khác. Không có id thì khóa theo nội dung + context.
   */
  private buildMistakeCacheKey(q: WrongQuestionItemDto): string {
    const questionId = this.stableQuestionId(q);
    const selected = this.normalizeMistakeText(q.user_selected_answer);
    const correct = this.normalizeMistakeText(q.correct_answer);
    const parts = questionId
      ? ['id', questionId, selected, correct]
      : ['text', String(q.context_id || ''), this.normalizeMistakeText(q.question_text), selected, correct];
    return createHash('sha256').update(parts.join('\u241F')).digest('hex');
  }

  private stableQuestionId(q: WrongQuestionItemDto): string | null {
    const id = typeof q.question_id === 'string' ? q.question_id.trim() : '';
    // Khi câu hỏi không có _id, backend dùng chỉ số câu làm id -> không ổn định giữa các bài, bỏ qua
    return /^[a-f\d]{24}$/i.test(id) ? id.toLowerCase() : null;
  }

  private isUsableExplanation(detail: AiExplanationDetail): boolean {
    return typeof detail.why_wrong === 'string' && detail.why_wrong.trim().length > 0
      && typeof detail.why_correct === 'string' && detail.why_correct.trim().length > 0;
  }

  private async saveMistakeExplanations(
    courseId: string,
    indexes: number[],
    questions: WrongQuestionItemDto[],
    keys: string[],
    aiByKey: Map<string, AiExplanationDetail>,
  ) {
    const ops = indexes
      .filter((i) => aiByKey.has(keys[i]))
      .map((i) => {
        const q = questions[i];
        const d = aiByKey.get(keys[i])!;
        return {
          updateOne: {
            filter: { cache_key: keys[i] },
            // $setOnInsert: nếu hai học viên cùng lúc tạo thì bản ghi đầu tiên được giữ, không ghi đè
            update: {
              $setOnInsert: {
                cache_key: keys[i],
                course_id: courseId || null,
                question_id: this.stableQuestionId(q),
                question_text: q.question_text,
                user_selected_answer: q.user_selected_answer,
                correct_answer: q.correct_answer,
                why_wrong: d.why_wrong!.trim(),
                why_correct: d.why_correct!.trim(),
                trap_identified: d.trap_identified?.trim() || '',
                recommended_topic: d.recommended_topic?.trim() || '',
                study_focus: d.study_focus?.trim() || '',
                hit_count: 0,
                last_used_at: null,
              },
            },
            upsert: true,
          },
        };
      });
    if (ops.length === 0) return;
    try {
      await this.explanationModel.bulkWrite(ops, { ordered: false });
    } catch (err: unknown) {
      this.logger.warn(`Không lưu được cache giải thích câu sai: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  private buildAdviceFromTopics(explanations: AiExplanationDetail[]): string {
    const topics = [...new Set(explanations.map((e) => e.recommended_topic?.trim()).filter((t): t is string => Boolean(t)))];
    if (topics.length === 0) return 'Xem lại từng câu sai bên dưới, ghi chú bẫy thường gặp và làm lại bài để củng cố.';
    return `Bạn nên ưu tiên ôn lại: ${topics.slice(0, 4).join('; ')}. Đọc kỹ phần giải thích từng câu và làm lại bài để củng cố.`;
  }

  private fallbackExplanation(q: WrongQuestionItemDto, idx: number): AiExplanationDetail {
    const [detail] = this.fallbackExplanationResponse([q]).explanations || [];
    return { ...detail, question_number: q.question_number !== undefined ? q.question_number : idx + 1 };
  }

  private fallbackExplanationResponse(safeWrongQuestions: WrongQuestionItemDto[]): AiExplanationResponse {
    return {
      summary: 'AI hiện chưa trả được phân tích. Dưới đây là đáp án đối chiếu và hướng ôn theo kỹ năng của câu hỏi.',
      overall_advice: 'Ưu tiên kỹ năng có điểm thấp hoặc nhiều câu chưa đúng. Xem lại câu sai trước khi làm bài mới.',
      explanations: safeWrongQuestions.map((q: WrongQuestionItemDto, idx: number) => {
        const skill = resolveCourseQuestionSkill({ ...q, skill_type: q.skill_type || q.domain });
        const labels: Record<string, string> = { LISTENING: 'Nghe (Listening)', READING: 'Đọc (Reading)', SPEAKING: 'Nói (Speaking)', WRITING: 'Viết (Writing)' };
        const focus: Record<string, string> = {
          LISTENING: 'Nghe lại audio, xác định từ khóa và thông tin được hỏi, rồi đối chiếu từng phương án.',
          READING: 'Đọc lại câu hoặc đoạn văn, tìm căn cứ cho đáp án và so sánh các phương án.',
          SPEAKING: 'Đối chiếu yêu cầu đề với câu trả lời và nhận xét chấm phần Nói.',
          WRITING: 'Đối chiếu yêu cầu đề với bài viết và nhận xét chấm phần Viết.',
        };
        return {
          question_number: q.question_number !== undefined ? q.question_number : idx + 1,
          question_text: q.question_text,
          user_selected: q.user_selected_answer,
          correct_answer: q.correct_answer,
          why_wrong: `Bạn đã chọn "${q.user_selected_answer}". Đáp án của bài là "${q.correct_answer}"; chưa có phân tích AI về nguyên nhân sai.`,
          why_correct: `Đối chiếu đáp án "${q.correct_answer}" với dữ kiện của câu hỏi.`,
          recommended_topic: skill ? labels[skill] : q.category || 'Xem lại câu sai',
          study_focus: skill ? focus[skill] : 'Xem lại dữ kiện và đáp án của câu hỏi trong Sổ tay lỗi sai.',
        };
      }),
    };
  }

  private async checkAndUnlockChapterIfRetestPassed(userId: string, courseId: string, passedModuleOrder: number) {
    const courseProgress = await this.courseProgressModel.findOne({ user_id: userId, course_id: courseId });
    if (!courseProgress || !courseProgress.chapter_lock?.is_locked) return;

    const lockedOrder = courseProgress.chapter_lock.current_chapter_order;
    if (passedModuleOrder === lockedOrder - 1) {
      const lockedModule = await this.moduleProgressModel.findOne({
        user_id: userId,
        course_id: courseId,
        order_index: lockedOrder,
      });

      if (lockedModule) {
        lockedModule.status = ModuleProgressStatus.IN_PROGRESS;
        lockedModule.is_locked_by_reminder = false;
        await lockedModule.save();
      }

      courseProgress.chapter_lock.is_locked = false;
      courseProgress.chapter_lock.violation_count = 0;
      await courseProgress.save();

      await this.outboxService.createEvent('notification_queue', 'COURSE_CHAPTER_UNLOCKED', {
        event: 'COURSE_CHAPTER_UNLOCKED',
        user_id: userId,
        course_id: courseId,
        unlocked_chapter_order: lockedOrder,
        timestamp: new Date().toISOString(),
      });

      this.logger.log(`🎉 [Retest Passed] Học viên [${userId}] thi đạt chương [${passedModuleOrder}] -> Đã mở khóa chương [${lockedOrder}] và reset vi phạm về 0/5.`);
    }
  }

  async getCourseAttemptDetail(userId: string, attemptId: string) {
    let targetCourseId = '';
    let targetModuleId = '';
    let testType = '';
    let attemptRecord: TestAttemptRecord | FinalTestAttemptRecord | null = null;

    const modProg = await this.moduleProgressModel.findOne({
      user_id: userId,
      'attempts.attempt_id': attemptId,
    });

    if (modProg && Array.isArray(modProg.attempts)) {
      const found = modProg.attempts.find((a) => a.attempt_id === attemptId);
      if (found) {
        targetCourseId = modProg.course_id;
        targetModuleId = modProg.module_id;
        testType = String(found.test_type || 'challenge');
        attemptRecord = found;
      }
    }

    if (!attemptRecord) {
      const courseProg = await this.courseProgressModel.findOne({
        user_id: userId,
        'final_test_attempts.attempt_id': attemptId,
      });
      if (courseProg && Array.isArray(courseProg.final_test_attempts)) {
        const found = courseProg.final_test_attempts.find((f) => f.attempt_id === attemptId);
        if (found) {
          targetCourseId = courseProg.course_id;
          testType = 'final-test';
          attemptRecord = found;
        }
      }
    }

    if (!attemptRecord) {
      const pendingSession =
        /^[a-f\d]{24}$/i.test(attemptId) && Types.ObjectId.isValid(attemptId)
          ? await this.sessionModel.findOne({ _id: attemptId, user_id: userId })
          : null;

      if (pendingSession && pendingSession.status !== CourseSessionStatus.IN_PROGRESS) {
        const snapshot = pendingSession.assessment_snapshot as CourseAssessmentSnapshot | undefined;
        let pendingRawQuestions = (snapshot?.questions || pendingSession.raw_questions || []) as Array<
          Record<string, unknown>
        >;
        if (pendingRawQuestions.length === 0) {
          const curriculum = await this.courseProgressService
            .getCourseCurriculumFromService(pendingSession.course_id, false)
            .catch(() => null);
          const allModules = (curriculum?.curriculum || curriculum?.modules || []) as Array<
            Record<string, unknown>
          >;
          const targetMod = allModules.find(
            (m) =>
              String(m._id) === String(pendingSession.module_id) ||
              String(m.id) === String(pendingSession.module_id),
          );
          if (pendingSession.test_type === 'challenge') {
            pendingRawQuestions = (targetMod?.challenge_questions || []) as Array<Record<string, unknown>>;
          } else if (pendingSession.test_type === 'post-mini') {
            pendingRawQuestions = (targetMod?.post_mini_questions || []) as Array<Record<string, unknown>>;
          } else if (pendingSession.test_type === 'final-test') {
            pendingRawQuestions = ((curriculum as Record<string, unknown>)?.final_test_questions ||
              ((curriculum as Record<string, unknown>)?.course as Record<string, unknown>)
                ?.final_test_questions ||
              []) as Array<Record<string, unknown>>;
          }
        }

        pendingRawQuestions = objectiveCourseQuestions(pendingRawQuestions);
        const interimAnswers = Array.isArray(pendingSession.interim_answers)
          ? pendingSession.interim_answers
          : [];
        const grading = this.gradeTestQuestions(pendingRawQuestions, interimAnswers);
        const skillSubmissions = await this.assessmentService.savedSkills(userId, attemptId);

        const skillScores: Record<string, number> = {
          ...((pendingSession.result?.skill_scores as Record<string, number> | undefined) || {}),
        };
        for (const skill of ['LISTENING', 'READING'] as const) {
          if (typeof skillScores[skill] === 'number') continue;
          const indexes = pendingRawQuestions
            .map((q, idx) => (resolveCourseQuestionSkill(q) === skill ? idx : -1))
            .filter((idx) => idx >= 0);
          if (indexes.length > 0) {
            skillScores[skill] = normalizeObjectiveScore(
              indexes.filter((idx) => grading.gradedQuestions[idx]?.is_correct).length,
              indexes.length,
            );
          }
        }
        if (pendingSession.objective_consensus_by_skill) {
          Object.assign(skillScores, pendingSession.objective_consensus_by_skill);
        }
        Object.assign(
          skillScores,
          skillTaskScores(
            snapshot,
            skillSubmissions.filter((item) => ['AI_GRADED', 'TEACHER_REVIEWED'].includes(item.status)),
            { allSubmissions: skillSubmissions },
          ),
        );

        const questions = pendingRawQuestions.map((q, idx) => {
          const options = Array.isArray(q.options) ? (q.options as string[]) : [];
          const graded = grading.gradedQuestions[idx];
          const qCorrect = String(q.correct_answer || '').trim();
          return {
            question_number: idx + 1,
            question_text: String(q.question_text || `Câu hỏi ${idx + 1}`),
            options,
            skill_type: resolveCourseQuestionSkill(q),
            domain: resolveCourseQuestionSkill(q),
            context_id: typeof q.context_id === 'string' ? q.context_id : undefined,
            grammar_knowledge_id:
              typeof q.grammar_knowledge_id === 'string' ? q.grammar_knowledge_id : undefined,
            exercise_type: typeof q.exercise_type === 'string' && q.exercise_type.trim() ? q.exercise_type : (typeof q.part_number === 'number' && Number.isInteger(q.part_number) && q.part_number >= 1 && q.part_number <= 7 ? `PART_${q.part_number}` : undefined),
            part_number: typeof q.part_number === 'number' ? q.part_number : undefined,
            correct_answer: qCorrect,
            correct_index: graded?.correct_index ?? -1,
            selected_index: graded?.selected_index,
            selected_option: graded?.selected_option || undefined,
            is_correct: graded?.is_correct,
            explanation: String(q.explanation || ''),
            media_url: typeof q.media_url === 'string' ? q.media_url : undefined,
            audio_url: courseQuestionAudioUrl(q, snapshot?.quiz_audio),
            image_url: typeof q.image_url === 'string' ? q.image_url : undefined,
          };
        });

        return {
          attempt_id: attemptId,
          test_type: String(pendingSession.test_type || 'challenge'),
          course_id: pendingSession.course_id,
          module_id: pendingSession.module_id || '',
          assessment_status: pendingSession.status,
          score: pendingSession.score ?? pendingSession.result?.score ?? null,
          skill_scores: skillScores,
          toeic_estimate: estimateToeicScores(skillScores),
          grading_version: snapshot?.version || pendingSession.result?.grading_version || 'course-assessment-v2',
          skill_submissions: skillSubmissions,
          correct_count: grading.correctCount,
          total_questions: grading.totalQuestions,
          is_passed: pendingSession.is_passed ?? pendingSession.result?.is_passed ?? null,
          submitted_at: pendingSession.submitted_at || pendingSession.started_at,
          total_time_seconds: courseSessionElapsedSeconds(pendingSession),
          questions,
        };
      }

      throw new NotFoundException(`Không tìm thấy dữ liệu lần thi: ${attemptId}`);
    }

    const curriculum = await this.courseProgressService.getCourseCurriculumFromService(targetCourseId, false);
    const allModules = (curriculum?.curriculum || curriculum?.modules || []) as Array<Record<string, unknown>>;
    const targetMod = allModules.find(
      (m) => String(m._id) === String(targetModuleId) || String(m.id) === String(targetModuleId)
    );

    let rawQuestions: Array<Record<string, unknown>> = [];
    if (testType === 'challenge') {
      rawQuestions = (targetMod?.challenge_questions || []) as Array<Record<string, unknown>>;
    } else if (testType === 'post-mini') {
      rawQuestions = (targetMod?.post_mini_questions || []) as Array<Record<string, unknown>>;
    } else if (testType === 'final-test') {
      rawQuestions = ((curriculum as Record<string, unknown>)?.final_test_questions ||
        ((curriculum as Record<string, unknown>)?.course as Record<string, unknown>)?.final_test_questions ||
        []) as Array<Record<string, unknown>>;
    }

    rawQuestions = objectiveCourseQuestions(rawQuestions);
    const savedGraded = Array.isArray(attemptRecord.graded_questions)
      ? attemptRecord.graded_questions
      : [];
    const frozenSession = /^[a-f\d]{24}$/i.test(attemptId) ? await this.sessionModel.findOne({ _id: attemptId, user_id: userId }) : null;
    if (frozenSession?.assessment_snapshot?.questions) rawQuestions = frozenSession.assessment_snapshot.questions;

    const savedAnswers = Array.isArray(attemptRecord.answers)
      ? attemptRecord.answers
      : [];

    const questions = rawQuestions.map((q, idx) => {
      const options = Array.isArray(q.options) ? (q.options as string[]) : [];
      const qCorrect = String(q.correct_answer || '').trim();
      const qCorrectUpper = qCorrect.toUpperCase();

      let correctIndex = -1;
      if (qCorrectUpper === 'A') correctIndex = 0;
      else if (qCorrectUpper === 'B') correctIndex = 1;
      else if (qCorrectUpper === 'C') correctIndex = 2;
      else if (qCorrectUpper === 'D') correctIndex = 3;
      else {
        const parsed = parseInt(qCorrect, 10);
        if (!isNaN(parsed) && parsed >= 0 && parsed < options.length) {
          correctIndex = parsed;
        } else {
          const matchIdx = options.findIndex((opt) => opt.trim().toLowerCase() === qCorrect.toLowerCase());
          if (matchIdx !== -1) {
            correctIndex = matchIdx;
          }
        }
      }

      const graded = savedGraded.find(
        (g) => Number(g.question_index) === idx || (g.question_id && String(g.question_id) === String(q._id ?? q.id))
      );
      const answer = savedAnswers.find(
        (a) => Number(a.question_index) === idx || (a.question_id && String(a.question_id) === String(q._id ?? q.id))
      );

      let isCorrect: boolean | undefined = undefined;
      let selectedIndex: number | undefined = undefined;
      let selectedOption: string | undefined = undefined;

      if (graded) {
        isCorrect = Boolean(graded.is_correct);
        selectedIndex = typeof graded.selected_index === 'number' ? graded.selected_index : undefined;
        selectedOption = typeof graded.selected_option === 'string' ? graded.selected_option : undefined;
        if (typeof graded.correct_index === 'number' && graded.correct_index >= 0) {
          correctIndex = graded.correct_index;
        }
      } else if (answer) {
        selectedIndex = typeof answer.selected_index === 'number' ? answer.selected_index : undefined;
        selectedOption = typeof answer.selected_option === 'string' ? answer.selected_option : undefined;
        if (selectedIndex !== undefined && selectedIndex === correctIndex) {
          isCorrect = true;
        } else if (selectedOption && selectedOption.toLowerCase() === qCorrect.toLowerCase()) {
          isCorrect = true;
        } else {
          isCorrect = false;
        }
      }

      return {
        question_number: idx + 1,
        question_text: String(q.question_text || `Câu hỏi ${idx + 1}`),
        options,
        skill_type: resolveCourseQuestionSkill(q),
        domain: resolveCourseQuestionSkill(q),
        context_id: typeof q.context_id === 'string' ? q.context_id : undefined,
        grammar_knowledge_id: typeof q.grammar_knowledge_id === 'string' ? q.grammar_knowledge_id : undefined,
        exercise_type: typeof q.exercise_type === 'string' ? q.exercise_type : undefined,
        part_number: typeof q.part_number === 'number' ? q.part_number : undefined,
        correct_answer: qCorrect,
        correct_index: correctIndex,
        selected_index: selectedIndex,
        selected_option: selectedOption,
        is_correct: isCorrect,
        explanation: String(q.explanation || ''),
        media_url: typeof q.media_url === 'string' ? q.media_url : undefined,
        audio_url: courseQuestionAudioUrl(q, frozenSession?.assessment_snapshot?.quiz_audio),
        image_url: typeof q.image_url === 'string' ? q.image_url : undefined,
      };
    });

    return {
      attempt_id: attemptId,
      test_type: testType,
      course_id: targetCourseId,
      module_id: targetModuleId,
      assessment_status: frozenSession?.status || CourseSessionStatus.SUBMITTED,
      score: attemptRecord.score,
      skill_scores: attemptRecord.skill_scores,
      toeic_estimate: estimateToeicScores(attemptRecord.skill_scores),
      grading_version: attemptRecord.grading_version || 'legacy',
      skill_submissions: /^[a-f\d]{24}$/i.test(attemptId) ? await this.assessmentService.savedSkills(userId, attemptId) : [],
      correct_count: attemptRecord.correct_count,
      total_questions: attemptRecord.total_questions,
      is_passed: attemptRecord.is_passed,
      submitted_at: attemptRecord.submitted_at,
      total_time_seconds: courseSessionElapsedSeconds(frozenSession),
      questions,
    };
  }

  private async submitSavedCourseTestSession(session: CourseTestSessionDocument) {
    const submission = { session_id: String(session._id), answers: session.interim_answers || [] };
    if (session.test_type === 'challenge') {
      return this.submitModuleChallenge(session.user_id, session.course_id, session.module_id, submission);
    }
    if (session.test_type === 'post-mini') {
      return this.submitModulePostMini(session.user_id, session.course_id, session.module_id, submission);
    }
    if (session.test_type === 'final-test') {
      return this.submitCourseFinalTest(session.user_id, session.course_id, submission);
    }
    throw new BadRequestException('Loại bài thi không hỗ trợ nộp phiên làm bài');
  }

  async startCourseTestSession(
    userId: string,
    courseId: string,
    moduleId: string,
    dto: StartCourseTestSessionDto,
  ) {
    const targetCourseId = await this.courseProgressService.resolveCourseIdForUser(userId, courseId);
    await this.ensureUserEnrolled(userId, targetCourseId);
    const { test_type, retry } = dto;

    const sessionScope = {
      user_id: userId,
      course_id: targetCourseId,
      module_id: moduleId || '',
      test_type,
    };
    let existing = await this.sessionModel.findOne({
      ...sessionScope,
      ...(dto.client_attempt_key
        ? { client_attempt_key: dto.client_attempt_key }
        : { status: { $in: [CourseSessionStatus.IN_PROGRESS, CourseSessionStatus.AWAITING_GRADING, CourseSessionStatus.FINALIZING] } }),
    });

    if (dto.client_attempt_key && !existing) {
      const unfinished = await this.sessionModel.find({ ...sessionScope, status: CourseSessionStatus.IN_PROGRESS });
      for (const previous of unfinished) {
        if (previous.assessment_snapshot) {
          await this.submitSavedCourseTestSession(previous);
        } else {
          await this.sessionModel.updateOne(
            { _id: previous._id, status: CourseSessionStatus.IN_PROGRESS },
            { $set: { status: CourseSessionStatus.EXPIRED, submitted_at: new Date() } },
          );
        }
      }
    }

    if (existing && !dto.client_attempt_key) {
      if (retry || !existing.assessment_snapshot) {
        existing.status = CourseSessionStatus.EXPIRED;
        existing.submitted_at = new Date();
        await existing.save();
        existing = null;
      }
    }

    if (!existing) {
      const editLock = await getCourseTestEditLock(
        this.redisService,
        targetCourseId,
        moduleId,
        test_type,
      );
      if (editLock) {
        throw new ConflictException({
          code: 'COURSE_TEST_BEING_EDITED',
          message: ASSESSMENT_BEING_EDITED_MESSAGE,
          edit_lock: editLock,
        });
      }
      const curriculum = await this.courseProgressService.getCourseCurriculumFromService(targetCourseId, false);
      const snapshot = await this.measurements.freeze(courseAssessmentSnapshot(curriculum as any, moduleId, test_type));
      const startedAt = new Date();
      const expiresAt = new Date(startedAt.getTime() + snapshot.duration_minutes * 60 * 1000);
      const newSession = {
        user_id: userId,
        course_id: targetCourseId,
        module_id: moduleId || '',
        test_type,
        started_at: startedAt,
        expires_at: expiresAt,
        duration_minutes: snapshot.duration_minutes,
        passing_score: snapshot.passing_score,
        assessment_snapshot: snapshot,
        order_index: snapshot.order_index,
        status: CourseSessionStatus.IN_PROGRESS,
        interim_answers: [],
        raw_questions: snapshot.questions,
        ...(dto.client_attempt_key ? { client_attempt_key: dto.client_attempt_key } : {}),
      };
      if (dto.client_attempt_key) {
        try {
          existing = await this.sessionModel.findOneAndUpdate(
            { ...sessionScope, client_attempt_key: dto.client_attempt_key },
            { $setOnInsert: newSession },
            { upsert: true, new: true, setDefaultsOnInsert: true },
          );
        } catch (error) {
          if (typeof error !== 'object' || error === null || !('code' in error) || error.code !== 11000) throw error;
          existing = await this.sessionModel.findOne({ ...sessionScope, client_attempt_key: dto.client_attempt_key });
          if (!existing) throw error;
        }
      } else {
        existing = await this.sessionModel.create(newSession);
      }
    }

    return {
      session_id: existing._id,
      skill_submissions: await this.assessmentService.savedSkills(userId, String(existing._id)),
      skill_profiles: { speaking: publicCourseSkillProfile(existing.assessment_snapshot?.speaking), writing: publicCourseSkillProfile(existing.assessment_snapshot?.writing) },
      skill_tasks: {
        speaking: snapshotSkillTasks(existing.assessment_snapshot, 'SPEAKING').map((task) => publicCourseSkillProfile(task)),
        writing: snapshotSkillTasks(existing.assessment_snapshot, 'WRITING').map((task) => publicCourseSkillProfile(task)),
      },
      questions: (existing.assessment_snapshot?.questions || []).map(({ correct_answer, explanation, ...question }) => question),
      started_at: existing.started_at,
      server_now: new Date(),
      submitted_at: existing.submitted_at,
      expires_at: existing.expires_at,
      duration_minutes: existing.duration_minutes,
      passing_score: existing.assessment_snapshot?.passing_score ?? existing.passing_score,
      minimum_scores: existing.assessment_snapshot?.minimum_scores || {},
      weights: existing.assessment_snapshot?.weights || {},
      interim_answers: existing.interim_answers || [],
      status: existing.status,
    };
  }

  async syncCourseTestAnswers(
    sessionId: string,
    userId: string,
    dto: SyncCourseTestAnswersDto,
  ) {
    const session = await this.sessionModel.findOne({
      _id: sessionId,
      user_id: userId,
      status: CourseSessionStatus.IN_PROGRESS,
    });

    if (!session) {
      return { success: false, message: 'Không tìm thấy phiên làm bài đang diễn ra' };
    }

    if (session.expires_at && session.expires_at.getTime() <= Date.now()) {
      return { success: false, is_expired: true, message: 'Bài thi đã hết thời gian làm bài' };
    }

    const currentMap = new Map<number, { question_index: number; question_id?: string; selected_index?: number; selected_option?: string; updated_at?: Date }>();
    if (Array.isArray(session.interim_answers)) {
      session.interim_answers.forEach((ans) => {
        if (typeof ans.question_index === 'number') currentMap.set(ans.question_index, ans);
      });
    }

    if (Array.isArray(dto.answers)) {
      dto.answers.forEach((ans) => {
        if (typeof ans.question_index === 'number') {
          currentMap.set(ans.question_index, {
            question_index: ans.question_index,
            question_id: ans.question_id,
            selected_index: ans.selected_index,
            selected_option: ans.selected_option,
            updated_at: new Date(),
          });
        }
      });
    }

    session.interim_answers = Array.from(currentMap.values());
    const saved = await this.sessionModel.updateOne(
      { _id: session._id, user_id: userId, status: CourseSessionStatus.IN_PROGRESS },
      { $set: { interim_answers: session.interim_answers } },
    );
    if (!saved.matchedCount) {
      return { success: false, message: 'Bài thi đã được nộp' };
    }

    if (dto.submit_on_exit) await this.submitSavedCourseTestSession(session);

    return {
      success: true,
      saved_count: session.interim_answers.length,
      expires_at: session.expires_at,
    };
  }

  async getActiveCourseTestSession(
    userId: string,
    courseId: string,
    moduleId?: string,
    testType?: string,
  ) {
    const targetCourseId = await this.courseProgressService.resolveCourseIdForUser(userId, courseId);
    const filter: Record<string, unknown> = {
      user_id: userId,
      course_id: targetCourseId,
      status: { $in: [CourseSessionStatus.IN_PROGRESS, CourseSessionStatus.AWAITING_GRADING, CourseSessionStatus.FINALIZING] },
    };
    if (moduleId) filter.module_id = moduleId;
    if (testType) filter.test_type = testType;

    const session = await this.sessionModel.findOne(filter);
    if (!session) return null;

    if (session.status === 'IN_PROGRESS' && session.expires_at && session.expires_at.getTime() <= Date.now()) {
      return {
        is_expired: true,
        session_id: session._id,
        status: CourseSessionStatus.EXPIRED,
      };
    }

    return {
      session_id: session._id,
      started_at: session.started_at,
      server_now: new Date(),
      submitted_at: session.submitted_at,
      expires_at: session.expires_at,
      duration_minutes: session.duration_minutes,
      interim_answers: session.interim_answers || [],
      status: session.status,
    };
  }

  private async finalizeAndSyncMistakes<T>(run: () => Promise<T>): Promise<T> {
    const result = await run();
    void this.syncPendingCourseMistakes().catch((err) => {
      this.logger.warn(`Đồng bộ câu sai ngay sau khi nộp chưa hoàn tất; cron sẽ thử lại: ${err?.message || err}`);
    });
    return result;
  }

  /** Retry pending deliveries from the authoritative saved session. */
  async syncPendingCourseMistakes() {
    const pending = await this.sessionModel.find({ 'mistake_sync.status': 'PENDING' })
      .select('+mistake_sync').sort({ submitted_at: 1 }).limit(20).lean();
    for (const row of pending) {
      const payload = (row as any).mistake_sync;
      try {
        const result = await this.discoveryClientService.callService<{ accepted: boolean; event_id: string }>('practice', '/practice/internal/course-mistakes/sync', { method: 'POST', body: payload, timeout: 15000 });
        if (result?.accepted && result.event_id === payload.event_id) {
          await this.sessionModel.updateOne({ _id: row._id, 'mistake_sync.event_id': payload.event_id, 'mistake_sync.status': 'PENDING' }, { $set: { 'mistake_sync.status': 'COMPLETE', 'mistake_sync.completed_at': new Date() } });
        }
      } catch (error) {
        this.logger.warn(`Không thể đồng bộ câu sai phiên ${String(row._id)}; sẽ thử lại.`);
      }
    }
  }

  async finalizeReadySession(sessionId: string) {
    const session = await this.sessionModel.findOne({ _id: sessionId,
      $or: [{ status: 'AWAITING_GRADING' }, { status: 'FINALIZING', finalizing_at: { $lt: new Date(Date.now() - 180000) } }],
    });
    if (!session) return;
    const dto = {
      session_id: String(session._id), score: 0, correct_count: 0,
      total_questions: session.raw_questions?.length || 0,
      answers: session.interim_answers || [], passing_score: session.passing_score, order_index: session.order_index,
    };
    // The existing finalizer recomputes authoritative scores and atomically claims the session.
    if (session.test_type === 'challenge' && session.module_id)
      return this.submitModuleChallenge(session.user_id, session.course_id, session.module_id, dto);
    if (session.test_type === 'post-mini' && session.module_id)
      return this.submitModulePostMini(session.user_id, session.course_id, session.module_id, dto);
    if (session.test_type === 'final-test')
      return this.submitCourseFinalTest(session.user_id, session.course_id, dto);
  }

  async notifyReadyResults() {
    const rows = await this.sessionModel.find({ status: 'SUBMITTED', result_notification_pending: true })
      .select('_id user_id course_id score').sort({ submitted_at: 1 }).limit(50).lean();
    for (const row of rows) {
      const key = `course-result:${row._id}`;
      await this.outboxService.createEvent('notification_queue', 'COURSE_TEST_GRADED', {
        event: 'COURSE_TEST_GRADED', event_id: key, idempotency_key: key,
        user_id: row.user_id, course_id: row.course_id, score: row.score, session_id: String(row._id),
        action_url: courseResultUrl(row.course_id, String(row._id)),
      });
      await this.sessionModel.updateOne({ _id: row._id }, { $set: { result_notification_pending: false } });
    }
  }

  async finalizeWaitingSessions() {
    const rows = await this.sessionModel.find({ $or: [
      { status: 'AWAITING_GRADING' },
      { status: 'FINALIZING', finalizing_at: { $lt: new Date(Date.now() - 180000) } },
    ] }).sort({ last_finalize_check_at: 1, submitted_at: 1 }).limit(50).select('_id').lean();
    for (const row of rows) {
      await this.sessionModel.updateOne({ _id: row._id }, { $set: { last_finalize_check_at: new Date() } });
      try { await this.finalizeReadySession(String(row._id)); }
      catch (error) { this.logger.warn(`Finalizing course session will retry: ${String(row._id)}`); }
    }
  }

  async autoSubmitExpiredSessions() {
    const expiredSessions = await this.sessionModel
      .find({
        status: CourseSessionStatus.IN_PROGRESS,
        expires_at: { $lte: new Date() },
      })
      .limit(20)
      .exec();

    for (const session of expiredSessions) {
      try {
        const submittedAnswers = (session.interim_answers || []).map((ans) => ({
          question_index: ans.question_index,
          question_id: ans.question_id,
          selected_index: ans.selected_index,
          selected_option: ans.selected_option,
        }));

        const rawQuestions = session.raw_questions || [];
        const { calculatedScore, correctCount } = this.gradeTestQuestions(
          rawQuestions,
          submittedAnswers,
        );
        const score = calculatedScore;

        if (session.test_type === 'challenge' && session.module_id) {
          await this.submitModuleChallenge(session.user_id, session.course_id, session.module_id, {
            session_id: String(session._id),
            score,
            correct_count: correctCount,
            total_questions: rawQuestions.length,
            passing_score: session.passing_score,
            order_index: session.order_index,
            answers: submittedAnswers,
          });
        } else if (session.test_type === 'post-mini' && session.module_id) {
          await this.submitModulePostMini(session.user_id, session.course_id, session.module_id, {
            session_id: String(session._id),
            score,
            correct_count: correctCount,
            total_questions: rawQuestions.length,
            order_index: session.order_index,
            answers: submittedAnswers,
          });
        } else if (session.test_type === 'final-test') {
          await this.submitCourseFinalTest(session.user_id, session.course_id, {
            session_id: String(session._id),
            score,
            correct_count: correctCount,
            total_questions: rawQuestions.length,
            answers: submittedAnswers,
          });
        }

      } catch (error) {
        this.logger.error(`Lỗi khi auto-submit session ${session._id}:`, error);
        await this.sessionModel.updateOne(
          { _id: session._id },
          { status: CourseSessionStatus.AWAITING_GRADING, submitted_at: new Date() },
        );
      }
    }
  }
}
