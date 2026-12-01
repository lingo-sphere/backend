import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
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
  ) {}

  async refreshReviewedResult(submission: UserSkillSubmission) {
    if (!submission.session_id) return;
    const session = await this.sessions.findOne({
      _id: submission.session_id,
      user_id: submission.user_id,
    });
    if (!session?.result || !session.assessment_snapshot) return;
    const scores = { ...session.result.skill_scores };
    const graded = await this.submissions
      .find({
        session_id: submission.session_id,
        user_id: submission.user_id,
        status: { $in: ['AI_GRADED', 'TEACHER_REVIEWED'] },
      })
      .lean();
    for (const item of graded) scores[item.skill] = item.final_score;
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
        progress.status = passed ? 'COMPLETED' : 'IN_PROGRESS';
        progress.completed_at = passed
          ? progress.completed_at || new Date()
          : null;
        await progress.save();
        if (passed)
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
    await this.sessions.updateOne(
      { _id: session._id },
      {
        $set: {
          score: aggregate.score,
          is_passed: aggregate.is_passed,
          result: revised,
        },
      },
    );
  }

  async assertSessionReviewOwner(sessionId: string, teacherId: string) {
    // A whole-test score edit must not bypass ownership of the underlying skill grades.
    const reviewed = await this.submissions.find({
      session_id: sessionId, isDeleted: { $ne: true }, status: 'TEACHER_REVIEWED',
    }).select('teacher_claimed_by teacher_id').lean();
    const conflict = reviewed.some(row => {
      const owner = row.teacher_claimed_by || row.teacher_id;
      return owner && String(owner) !== teacherId;
    });
    if (conflict) throw new ConflictException('Bài có kỹ năng thuộc quyền chấm của giáo viên khác. Không được sửa điểm qua màn hình kết quả tổng.');
  }

  async savedSkills(userId: string, sessionId: string) {
    return this.submissions
      .find({ user_id: userId, session_id: sessionId })
      .select('-task_snapshot -grading_token -grading_started_at -late_ai_evaluation -late_ai_received_at -teacher_claimed_by')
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
        scores[skill] = Math.round(
          (indexes.filter((idx) => grading.gradedQuestions[idx]?.is_correct)
            .length /
            indexes.length) *
            100,
        );
    }
    const skills = await this.submissions
      .find({
        user_id: userId,
        course_id: courseId,
        session_id: String(session._id),
        status: { $in: ['AI_GRADED', 'TEACHER_REVIEWED'] },
        grading_version: { $exists: true },
      })
      .lean();
    for (const item of skills)
      if (
        ['SPEAKING', 'WRITING'].includes(item.skill) &&
        typeof item.final_score === 'number'
      )
        scores[item.skill as CourseSkill] = item.final_score;
    // Legacy two-skill tests may consist of a single question category.
    const aggregate =
      snapshot.required.length === 2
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
        session_id: String(session._id),
        skill_scores: scores,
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
      };
      const mistakes = grading.gradedQuestions.flatMap((graded: any, index: number) => {
        if (graded.is_correct) return [];
        const question = snapshot.questions[index];
        if (!question) return [];
        const options = Array.isArray(question.options) ? question.options : [];
        const correctText = graded.correct_index >= 0 && options[graded.correct_index] !== undefined
          ? String(options[graded.correct_index]) : String(graded.correct_answer || '');
        return [{
          question_id: `course:${courseId}:${moduleId || 'final'}:${testType}:${question.id || question._id || index}`,
          question_text: String(question.question_text || `Câu ${index + 1}`),
          options: options.map((text: unknown, i: number) => ({ key: String.fromCharCode(65 + i), text: String(text) })),
          user_answer: String(graded.selected_option || 'Chưa làm'), correct_answer: correctText,
          explanation: String(question.explanation || ''), domain: graded.skill_type || 'GENERAL',
          context_id: question.context_id, grammar_knowledge_id: question.grammar_knowledge_id,
          exercise_type: question.exercise_type,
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
