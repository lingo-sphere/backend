import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { randomUUID } from 'crypto';
import { estimateToeicScores, normalizeObjectiveScore } from '@libs/common/src/utils/toeic-scoring.util';
import { OutboxService } from '@libs/common/src';
import { courseGradeAdjustmentNotification } from '@libs/common/src/utils/course-grade-adjustment.util';
import { IndependentGradingService } from '@libs/common/src/independent-grading/independent-grading.service';
import {
  CourseTestSession,
  CourseTestSessionModel,
} from '../schemas/course-test-session.schema';
import {
  UserSkillSubmission,
  UserSkillSubmissionModel,
} from '../schemas/user-skill-submission.schema';
import {
  aggregateCourseScores,
  CourseAssessmentSnapshot,
  CourseSkill,
  skillTaskScores,
} from './course-assessment.util';
import {
  UserCourseProgress,
  UserCourseProgressModel,
} from '../schemas/user-course-progress.schema';
import {
  UserModuleProgress,
  UserModuleProgressModel,
} from '../schemas/user-module-progress.schema';

@Injectable()
export class CourseAssessmentService {
  constructor(
    @InjectModel(CourseTestSession.name)
    private readonly sessions: CourseTestSessionModel,
    @InjectModel(UserSkillSubmission.name)
    private readonly submissions: UserSkillSubmissionModel,
    @InjectModel(UserCourseProgress.name)
    private readonly courses: UserCourseProgressModel,
    @InjectModel(UserModuleProgress.name)
    private readonly modules: UserModuleProgressModel,
    @Optional() private readonly independent?: IndependentGradingService,
    @Optional() private readonly outbox?: OutboxService,
  ) {}

  async refreshReviewedResult(submission: UserSkillSubmission) {
    if (!submission.session_id) return;
    const token = randomUUID();
    const locked = await this.sessions.findOneAndUpdate({ _id: submission.session_id, user_id: submission.user_id,
      $or: [{ review_refresh_until: { $exists: false } }, { review_refresh_until: { $lte: new Date() } }] },
      { $set: { review_refresh_token: token, review_refresh_until: new Date(Date.now() + 60_000) } }, { new: true });
    if (!locked) {
      if (!await this.sessions.exists({ _id: submission.session_id, user_id: submission.user_id })) return;
      throw new ConflictException('Kết quả khóa học đang được đồng bộ; hệ thống sẽ thử lại');
    }
    try { return await this.refreshReviewedResultLocked(submission, token); }
    finally { await this.sessions.updateOne({ _id: submission.session_id, review_refresh_token: token }, { $unset: { review_refresh_until: 1, review_refresh_token: 1 } }); }
  }

  private async refreshReviewedResultLocked(submission: UserSkillSubmission, token: string) {
    if (!submission.session_id) return;
    const session = await this.sessions.findOne({
      _id: submission.session_id,
      user_id: submission.user_id,
    });
    if (!session?.result || !session.assessment_snapshot) return;
    const scores = { ...session.result.skill_scores, ...(session.objective_consensus_by_skill || {}) };
    const allForSession = await this.submissions
      .find({
        session_id: submission.session_id,
        user_id: submission.user_id,
      })
      .select('skill task_index status final_score')
      .lean();
    const graded = allForSession.filter((row) =>
      ['AI_GRADED', 'TEACHER_REVIEWED'].includes(String(row.status)),
    );
    delete scores.SPEAKING;
    delete scores.WRITING;
    Object.assign(
      scores,
      skillTaskScores(session.assessment_snapshot, graded, {
        allSubmissions: allForSession,
      }),
    );
    const aggregate = aggregateCourseScores(
      session.assessment_snapshot as CourseAssessmentSnapshot,
      scores,
    );
    if (aggregate.score === null) return;
    const revised: Record<string, any> = {
      ...session.result,
      score: aggregate.score,
      final_test_score: aggregate.score,
      is_passed: aggregate.is_passed,
      skill_scores: scores,
      toeic_estimate: estimateToeicScores(scores),
    };
    const reviseAttempts = (attempts: any[]) =>
      (attempts || []).map((attempt) =>
        String(attempt.attempt_id) === submission.session_id
          ? {
              ...(attempt.toObject ? attempt.toObject() : attempt),
              score: aggregate.score,
              is_passed: aggregate.is_passed,
              skill_scores: scores,
            }
          : attempt,
      );
    if (session.test_type === 'final-test') {
      const progress = await this.courses.findOne({
        user_id: submission.user_id,
        course_id: submission.course_id,
      });
      if (progress) {
        progress.final_test_attempts = reviseAttempts(
          progress.final_test_attempts,
        );
        progress.final_test_score = Math.max(
          0,
          ...progress.final_test_attempts.map((item) => item.score),
        );
        const passed = progress.final_test_attempts.some(
          (item) => item.is_passed,
        );
        progress.status = passed ? 'COMPLETED' : 'IN_PROGRESS';
        progress.completed_at = passed
          ? progress.completed_at || new Date()
          : null;
        progress.progress_percentage = passed
          ? 100
          : Math.min(
              99,
              Math.round(
                (progress.completed_lessons_count /
                  Math.max(1, progress.total_lessons_count)) *
                  100,
              ),
            );
        if (progress.final_test_attempt_id === submission.session_id) {
          progress.growth_chart_data = (progress.growth_chart_data || []).map(point => point.stage === 'Final Test' ? { stage: point.stage, score: aggregate.score, timestamp: point.timestamp } : point);
        }
        progress.total_score_growth = null;
        progress.total_growth_percentage = null;
        await progress.save();
        revised.highest_score = progress.final_test_score;
        revised.final_test_attempts = progress.final_test_attempts;
        revised.status = progress.status;
        revised.growth_chart_data = progress.growth_chart_data;
        revised.total_score_growth = progress.total_score_growth;
        revised.total_growth_percentage = progress.total_growth_percentage;
      }
    } else {
      const progress = await this.modules.findOne({
        user_id: submission.user_id,
        course_id: submission.course_id,
        module_id: session.module_id,
      });
      if (progress) {
        const accessWasGranted = Boolean(progress.next_chapter_unlocked_at || progress.completed_at ||
          ['COMPLETED', 'SKIPPED_BY_CHALLENGE'].includes(progress.status) || (progress.attempts || []).some(item => item.is_passed));
        const accessGrantedAt = progress.next_chapter_unlocked_at || progress.completed_at || new Date();
        progress.attempts = reviseAttempts(progress.attempts);
        const challenge = progress.attempts.filter(
          (item) => item.test_type === 'challenge',
        );
        const post = progress.attempts.filter(
          (item) => item.test_type === 'post-mini',
        );
        progress.challenge_score = Math.max(
          0,
          ...challenge.map((item) => item.score),
        );
        progress.post_mini_score = Math.max(
          0,
          ...post.map((item) => item.score),
        );
        progress.is_passed_by_challenge = challenge.some(
          (item) => item.is_passed,
        );
        const passed = progress.attempts.some((item) => item.is_passed);
        if (passed || accessWasGranted) progress.next_chapter_unlocked_at = accessGrantedAt;
        progress.status = passed ? 'COMPLETED' : 'IN_PROGRESS';
        progress.completed_at = passed
          ? progress.completed_at || new Date()
          : null;
        await progress.save();
        if (passed || accessWasGranted)
          await this.modules.updateOne(
            {
              user_id: submission.user_id,
              course_id: submission.course_id,
              order_index: progress.order_index + 1,
              status: 'LOCKED',
            },
            { $set: { status: 'IN_PROGRESS' } },
          );
        revised.highest_score =
          session.test_type === 'challenge'
            ? progress.challenge_score
            : progress.post_mini_score;
        revised.attempts = progress.attempts;
        revised.status = progress.status;
      }
    }
    const written = await this.sessions.updateOne(
      { _id: session._id, review_refresh_token: token },
      {
        $set: {
          score: aggregate.score,
          is_passed: aggregate.is_passed,
          result: revised,
        },
      },
    );
    if (!written.matchedCount) throw new ConflictException('Phiên đồng bộ đã thay đổi; hệ thống sẽ tính lại từ điểm mới nhất');
  }

  async assertSessionReviewOwner(sessionId: string, teacherId: string) {
    await this.independent?.assertSessionNotFinalized(sessionId, teacherId);
    const locked = await this.sessions.exists({ _id: sessionId, score_source: { $in: ['TEACHER_CONSENSUS', 'TEACHER_INDEPENDENT'] } });
    if (locked) throw new ConflictException('Phần trắc nghiệm đã chốt điểm giáo viên và khóa vĩnh viễn');
    // A whole-test score edit must not bypass ownership of the underlying skill grades.
    const reviewed = await this.submissions.find({
      session_id: sessionId, isDeleted: { $ne: true }, status: 'TEACHER_REVIEWED',
    }).select('teacher_claimed_by teacher_id score_source').lean();
    if (reviewed.some(row => ['TEACHER_CONSENSUS', 'TEACHER_INDEPENDENT'].includes(row.score_source))) throw new ConflictException('Có kỹ năng đã chốt điểm giáo viên; không sửa điểm qua màn hình tổng');
    const conflict = reviewed.some(row => {
      const owner = row.teacher_claimed_by || row.teacher_id;
      return owner && String(owner) !== teacherId;
    });
    if (conflict) throw new ConflictException('Bài có kỹ năng thuộc quyền chấm của giáo viên khác. Không được sửa điểm qua màn hình kết quả tổng.');
  }

  async independentSessionCandidates(courseId?: string) {
    const rows = await this.sessions.find({ ...(courseId ? { course_id: courseId } : {}), isDeleted: { $ne: true }, status: { $ne: 'IN_PROGRESS' },
      'raw_questions.0': { $exists: true }, score_source: { $nin: ['TEACHER_CONSENSUS', 'TEACHER_INDEPENDENT'] },
    }).select('_id course_id submitted_at started_at').lean();
    return rows.map(row => ({ id: String(row._id), source_key: `COURSE_SESSION:${row._id}`, skill: 'OBJECTIVE', source_kind: 'COURSE_SESSION',
      course_id: row.course_id, title: 'Trắc nghiệm kiểm tra khóa học', since: row.submitted_at || row.started_at, has_appeal: false }));
  }

  async applyObjectiveDecision(job: any) {
    const row = await this.sessions.findById(job.context.id);
    if (!row || !job.consensus || job.grading_status !== 'FINALIZED') throw new NotFoundException('Thiếu phiên kiểm tra/điểm giáo viên');
    const scoreSource = job.consensus.method === 'SINGLE_TEACHER' ? 'TEACHER_INDEPENDENT' : 'TEACHER_CONSENSUS';
    if (row.teacher_consensus_summary?.source_key !== job.source_key) {
      const selected = job.votes.filter(v => job.consensus.selected_reviewers.includes(v.reviewer_id));
      if (!selected.length || (job.consensus.method === 'SINGLE_TEACHER' && selected.length !== 1)) throw new BadRequestException('Thiếu phiếu giáo viên đã chốt');
      const bySkill: Record<string, number> = {};
      for (const skill of ['LISTENING', 'READING']) {
        const questions = (job.context.question_skills || []).filter(q => q.skill === skill);
        if (questions.length) bySkill[skill] = Math.round(100 * questions.reduce((sum, q) => {
          if (job.consensus.method === 'SINGLE_TEACHER') return sum + Number(selected[0].assessment.question_grades.find(g => g.index === q.index)?.is_correct || false);
          // Only retry already-final historical deliveries without changing their stored result.
          return sum + selected.reduce((n, v) => n + Number(v.assessment.question_grades.find(g => g.index === q.index)?.is_correct || false), 0) / selected.length;
        }, 0) / questions.length);
      }
      if (!Object.keys(bySkill).length && row.assessment_snapshot) throw new BadRequestException('Đề trắc nghiệm chưa phân loại Nghe/Đọc; không suy đoán điểm kỹ năng');
      const reviewRevision = (row.review_revision || 0) + 1;
      const updated = await this.sessions.updateOne({ _id: row._id, score_source: { $nin: ['TEACHER_CONSENSUS', 'TEACHER_INDEPENDENT'] } }, { $set: {
        score_source: scoreSource, grading_status: 'FINALIZED', objective_consensus_by_skill: bySkill,
        original_auto_result: row.result,
        ...(job.consensus.method === 'SINGLE_TEACHER' ? { teacher_id: job.consensus.selected_reviewers[0], reviewed_at: job.consensus.finalized_at } : {}),
        teacher_consensus_summary: { ...job.consensus, source_key: job.source_key, case_id: String(job._id) },
        review_revision: reviewRevision,
        // Legacy tests without a frozen assessment have only an overall quiz score.
        ...(!row.assessment_snapshot ? { score: job.consensus.score, teacher_score: job.consensus.score,
          is_passed: job.consensus.score >= (row.passing_score ?? 80) } : {}),
      } });
      if (!updated.modifiedCount) throw new ConflictException('Phiên kiểm tra đã được chốt bởi nguồn khác');
      row.review_revision = reviewRevision;
    }
    if (row.assessment_snapshot) await this.refreshReviewedResult({ session_id: String(row._id), user_id: row.user_id, course_id: row.course_id } as any);
    const notification = courseGradeAdjustmentNotification({
      _id: row._id, user_id: row.user_id, course_id: row.course_id, session_id: String(row._id),
      ai_score: row.original_auto_result?.score ?? row.score,
    }, job.consensus.score, row.review_revision || 1, job.consensus.feedback);
    if (notification) await this.outbox?.createEvent('notification_queue', 'COURSE_GRADE_ADJUSTED', notification.payload);
  }

  async savedSkills(userId: string, sessionId: string) {
    return this.submissions
      .find({ user_id: userId, session_id: sessionId })
      .select('-task_snapshot -grading_token -grading_started_at -late_ai_evaluation -late_ai_received_at -teacher_claimed_by -grade_change_notifications')
      .lean();
  }

  async getSession(userId: string, courseId: string, sessionId: string) {
    if (!/^[a-f\d]{24}$/i.test(sessionId || ''))
      throw new BadRequestException('Cần phiên làm bài hợp lệ');
    const session = await this.sessions.findOne({
      _id: sessionId,
      user_id: userId,
      course_id: courseId,
    });
    if (!session?.assessment_snapshot)
      throw new NotFoundException(
        'Không tìm thấy phiên thi. Vui lòng mở lại bài kiểm tra.',
      );
    return session;
  }

  async finalize(
    userId: string,
    courseId: string,
    moduleId: string,
    testType: string,
    dto: any,
    gradeQuiz: (questions: any[], answers: any[]) => any,
    persist: (dto: any) => Promise<any>,
  ) {
    const session = await this.getSession(userId, courseId, dto.session_id);
    if (
      (session.module_id || 'final') !== (moduleId || 'final') ||
      session.test_type !== testType
    )
      throw new BadRequestException('Phiên thi không khớp bài kiểm tra');
    if (session.result) return session.result;
    const snapshot = session.assessment_snapshot as CourseAssessmentSnapshot;
    // First submission freezes quiz answers even when AI grades are not ready yet.
    await this.sessions.updateOne(
      { _id: session._id, status: 'IN_PROGRESS' },
      {
        $set: {
          status: 'AWAITING_GRADING',
          submitted_at: new Date(),
          interim_answers:
            session.expires_at.getTime() <= Date.now()
              ? session.interim_answers
              : dto.answers || [],
        },
      },
    );
    const frozen = await this.sessions.findById(session._id);
    const grading = gradeQuiz(snapshot.questions, frozen.interim_answers || []);
    const scores: Partial<Record<CourseSkill, number>> = {};
    for (const skill of ['LISTENING', 'READING'] as const) {
      const indexes = snapshot.questions
        .map((q, idx) => (q.skill_type === skill ? idx : -1))
        .filter((idx) => idx >= 0);
      if (indexes.length)
        scores[skill] = normalizeObjectiveScore(
          indexes.filter((idx) => grading.gradedQuestions[idx]?.is_correct).length,
          indexes.length,
        );
    }
    const allSkills = await this.submissions
      .find({
        user_id: userId,
        course_id: courseId,
        session_id: String(session._id),
      })
      .select('skill task_index status final_score grading_version')
      .lean();
    const skills = allSkills.filter(
      (row) =>
        ['AI_GRADED', 'TEACHER_REVIEWED'].includes(String(row.status)) &&
        row.grading_version !== undefined &&
        row.grading_version !== null,
    );
    // Phiên đã chuyển sang AWAITING_GRADING (khóa nộp mới): task S/W có bài nộp đang chấm sẽ tiếp tục chờ,
    // còn task S/W không có bài nộp nào (thoát sớm / bỏ qua / hết giờ) được tính 0 điểm để chốt kết quả ngay.
    Object.assign(
      scores,
      skillTaskScores(snapshot, skills, { allSubmissions: allSkills }),
    );
    Object.assign(scores, frozen.objective_consensus_by_skill || {});
    // Legacy L/R tests may consist of a single question category; S/W must use their AI grades.
    const aggregate =
      snapshot.required.length === 2 && snapshot.required.every(skill => ['LISTENING', 'READING'].includes(skill)) && !frozen.objective_consensus_by_skill
        ? {
            score: grading.calculatedScore,
            is_passed: grading.calculatedScore >= snapshot.passing_score,
            missing_skills: [],
          }
        : aggregateCourseScores(snapshot, scores);
    if (aggregate.score === null)
      return {
        ...aggregate,
        final_test_score: null,
        assessment_status: 'AWAITING_GRADING',
        submitted_at: frozen.submitted_at,
        session_id: String(session._id),
        skill_scores: scores,
        toeic_estimate: estimateToeicScores(scores),
        message:
          'Đã nộp bài. Đang chờ đủ kết quả chấm và xác thực Speaking/Writing; chưa ghi nhận điểm tổng hoặc kết luận đạt.',
      };
    const claimed = await this.sessions.findOneAndUpdate(
      {
        _id: session._id,
        $or: [
          { status: 'AWAITING_GRADING' },
          {
            status: 'FINALIZING',
            finalizing_at: { $lt: new Date(Date.now() - 180000) },
          },
        ],
      },
      { $set: { status: 'FINALIZING', finalizing_at: new Date() } },
      { new: true },
    );
    if (!claimed)
      throw new ConflictException(
        'Kết quả đang được lưu. Vui lòng thử lại sau.',
      );
    try {
      const result = await persist({
        ...dto,
        order_index: snapshot.order_index,
        answers: frozen.interim_answers,
        assessment: { ...aggregate, skill_scores: scores, snapshot, grading },
        challenge_attempt_id: String(session._id),
        post_mini_attempt_id: String(session._id),
        final_test_attempt_id: String(session._id),
      });
      const response = {
        ...result,
        assessment_status: 'COMPLETED',
        session_id: String(session._id),
        skill_scores: scores,
        grading_version: snapshot.version,
        score_label: 'Điểm đánh giá nội bộ khóa học',
        toeic_estimate: estimateToeicScores(scores),
      };
      const mistakes = grading.gradedQuestions.flatMap((graded: any, index: number) => {
        if (graded.is_correct) return [];
        const question = snapshot.questions[index];
        if (!question) return [];
        const options = Array.isArray(question.options) ? question.options : [];
        const correctText = graded.correct_index >= 0 && options[graded.correct_index] !== undefined
          ? String(options[graded.correct_index]) : String(graded.correct_answer || '');
        const partNumber = Number(question.part_number);
        const resolvedExerciseType =
          question.exercise_type ||
          (Number.isInteger(partNumber) && partNumber >= 1 && partNumber <= 7
            ? `PART_${partNumber}`
            : undefined);
        return [{
          question_id: `course:${courseId}:${moduleId || 'final'}:${testType}:${question.id || question._id || index}`,
          question_text: String(question.question_text || `Câu ${index + 1}`),
          options: options.map((text: unknown, i: number) => ({ key: String.fromCharCode(65 + i), text: String(text) })),
          user_answer: String(graded.selected_option || 'Chưa làm'), correct_answer: correctText,
          explanation: String(question.explanation || ''), domain: graded.skill_type || 'GENERAL',
          context_id: question.context_id, grammar_knowledge_id: question.grammar_knowledge_id,
          exercise_type: resolvedExerciseType,
          question_data: { course_review: { media_url: question.media_url, audio_url: graded.skill_type === 'LISTENING' ? (question.audio_url || (/\.(mp3|wav|ogg|m4a|aac|webm)(?:[?#].*)?$/i.test(String(question.media_url || '')) ? question.media_url : snapshot.quiz_audio)) : undefined, image_url: question.image_url, part_number: question.part_number } },
        }];
      });
      await this.sessions.updateOne(
        { _id: session._id },
        {
          $set: {
            status: 'SUBMITTED',
            score: aggregate.score,
            is_passed: aggregate.is_passed,
            result: response,
            result_notification_pending: true,
            mistake_sync: { status: mistakes.length ? 'PENDING' : 'COMPLETE', event_id: `course-test:${session._id}`, user_id: userId, course_id: courseId, test_type: testType, mistakes },
          },
        },
      );
      return response;
    } catch (error) {
      await this.sessions.updateOne(
        { _id: session._id, status: 'FINALIZING' },
        { $set: { status: 'AWAITING_GRADING' } },
      );
      throw error;
    }
  }
}
