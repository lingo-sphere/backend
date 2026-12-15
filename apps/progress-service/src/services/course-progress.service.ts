// Service quản lý tiến độ học tập khóa học, baseline, biểu đồ tăng trưởng và bài học.

import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { OutboxService } from '@libs/common/src';
import { DiscoveryClientService } from '@libs/config/src';
import { CourseMeasurementService } from './course-measurement.service';
import { courseSessionElapsedSeconds } from './course-assessment.util';
import { estimateToeicScores, ToeicEstimate, TOEIC_SCORING_VERSION } from '@libs/common/src/utils/toeic-scoring.util';
import { mergeTeacherReviews, teacherReviewSummary } from '@libs/common/src/utils/teacher-review-summary.util';
import { UserCourseProgress, UserCourseProgressDocument, UserCourseProgressModel, ProgressStatus, BaselineSource } from '@apps/progress-service/src/schemas/user-course-progress.schema';
import { UserModuleProgress, UserModuleProgressDocument, UserModuleProgressModel, ModuleProgressStatus } from '@apps/progress-service/src/schemas/user-module-progress.schema';
import { UserLessonRecord, UserLessonRecordModel } from '@apps/progress-service/src/schemas/user-lesson-record.schema';
import { UserSkillSubmission, UserSkillSubmissionModel } from '@apps/progress-service/src/schemas/user-skill-submission.schema';
import { CourseTestSession, CourseTestSessionModel } from '@apps/progress-service/src/schemas/course-test-session.schema';
import { EnrollCourseDto } from '@apps/progress-service/src/dto/enroll-course.dto';
import { CompleteLessonDto } from '@apps/progress-service/src/dto/complete-lesson.dto';
import { EstablishBaselineDto } from '@apps/progress-service/src/dto/establish-baseline.dto';

export interface CourseCurriculumModuleItem {
  _id?: string | { toString(): string };
  order_index?: number;
  title?: string;
  total_lessons?: number;
}

export interface CourseCurriculumData {
  total_lessons?: number;
  total_modules?: number;
  curriculum?: CourseCurriculumModuleItem[];
  [key: string]: unknown;
}

@Injectable()
export class CourseProgressService {
  private readonly logger = new Logger(CourseProgressService.name);

  constructor(
    @InjectModel(UserCourseProgress.name) private readonly courseProgressModel: UserCourseProgressModel,
    @InjectModel(UserModuleProgress.name) private readonly moduleProgressModel: UserModuleProgressModel,
    @InjectModel(UserLessonRecord.name) private readonly lessonRecordModel: UserLessonRecordModel,
    @InjectModel(UserSkillSubmission.name) private readonly skillSubmissionModel: UserSkillSubmissionModel,
    @InjectModel(CourseTestSession.name) private readonly sessionModel: CourseTestSessionModel,
    private readonly outboxService: OutboxService,
    private readonly discoveryClientService: DiscoveryClientService,
    private readonly measurements: CourseMeasurementService,
  ) {}

  async resolveCourseIdForUser(_userId: string, courseId: string): Promise<string> {
    if (!courseId) return '';
    if (Types.ObjectId.isValid(courseId)) {
      return courseId;
    }
    const match = courseId.match(/-c([a-fA-F0-9]{24})\.html$/i) || courseId.match(/c([a-fA-F0-9]{24})/i);
    if (match && match[1]) {
      return match[1];
    }
    try {
      const cleanSlug = courseId.replace(/\.html$/i, '');
      const course = await this.discoveryClientService.callService<{ _id?: string; id?: string }>(
        'course-service',
        `/courses/${encodeURIComponent(cleanSlug)}`,
        { timeout: 3000 },
      );
      if (course?._id) {
        return String(course._id);
      }
    } catch {}
    return courseId;
  }

  async getCourseCurriculumFromService(courseId: string, sanitize = true): Promise<CourseCurriculumData | null> {
    return this.discoveryClientService.callService<CourseCurriculumData>(
      'course-service',
      `/courses/${courseId}/curriculum?sanitize=${sanitize}`,
      { timeout: 5000 },
    );
  }

  async enrollCourse(userId: string, dto: EnrollCourseDto) {
    const { course_id, total_lessons_count, total_modules_count } = dto;
    let progress = await this.courseProgressModel.findOne({ user_id: userId, course_id });
    if (progress) {
      return progress;
    }

    const curriculum = await this.getCourseCurriculumFromService(course_id).catch(() => null);
    const realTotalModules = curriculum?.total_modules || total_modules_count || 1;
    const realTotalLessons = curriculum?.total_lessons || total_lessons_count || 0;

    progress = await this.courseProgressModel.create({
      user_id: userId,
      course_id,
      total_lessons_count: realTotalLessons,
      total_modules_count: realTotalModules,
      completed_lessons_count: 0,
      completed_modules_count: 0,
      progress_percentage: 0,
      status: ProgressStatus.IN_PROGRESS,
      baseline_source: BaselineSource.NONE,
      baseline_score: 0,
      is_baseline_established: false,
      growth_chart_data: [],
    });

    if (curriculum?.modules && Array.isArray(curriculum.modules) && curriculum.modules.length > 0) {
      for (const [idx, mod] of curriculum.modules.entries()) {
        const modId = String(mod._id);
        const existingModule = await this.moduleProgressModel.findOne({ user_id: userId, course_id, module_id: modId });
        if (!existingModule) {
          await this.moduleProgressModel.create({
            user_id: userId,
            course_id,
            module_id: modId,
            order_index: mod.order_index || idx + 1,
            status: idx === 0 ? ModuleProgressStatus.IN_PROGRESS : ModuleProgressStatus.LOCKED,
          });
        }
      }
    } else {
      const totalModules = realTotalModules;
      for (let i = 1; i <= totalModules; i++) {
        const existingModule = await this.moduleProgressModel.findOne({ user_id: userId, course_id, order_index: i });
        if (!existingModule) {
          await this.moduleProgressModel.create({
            user_id: userId,
            course_id,
            module_id: `mod_${course_id}_${i}`,
            order_index: i,
            status: i === 1 ? ModuleProgressStatus.IN_PROGRESS : ModuleProgressStatus.LOCKED,
          });
        }
      }
    }

    return progress;
  }

  private hasGenuineCourseActivity(
    cp: UserCourseProgressDocument | undefined,
    userMods: UserModuleProgressDocument[],
    completedLessonsCount: number,
  ): boolean {
    if (completedLessonsCount > 0) return true;
    if (cp) {
      if ((cp.completed_lessons_count || 0) > 0) return true;
      if (cp.is_baseline_established) return true;
      if (cp.final_test_attempt_id) return true;
      if (Array.isArray(cp.final_test_attempts) && cp.final_test_attempts.length > 0) return true;
      if (cp.last_video_watched_at) return true;
      if (cp.study_schedule?.is_reminder_enabled) return true;
    }
    return userMods.some(
      (m) =>
        Boolean(m.challenge_taken) ||
        Boolean(m.challenge_attempt_id) ||
        Boolean(m.post_mini_attempt_id) ||
        (Array.isArray(m.attempts) && m.attempts.length > 0) ||
        m.status === ModuleProgressStatus.COMPLETED ||
        m.status === ModuleProgressStatus.SKIPPED_BY_CHALLENGE,
    );
  }

  async establishBaseline(userId: string, courseId: string, dto: EstablishBaselineDto) {
    const targetCourseId = await this.resolveCourseIdForUser(userId, courseId);
    const { baseline_source, baseline_score } = dto;
    let progress = await this.courseProgressModel.findOne({ user_id: userId, course_id: targetCourseId });
    if (!progress) {
      const enrollmentStatus = await this.discoveryClientService
        .callService<{ is_enrolled?: boolean }>(
          'course-service',
          `/courses/${targetCourseId}/enrollment-status`,
          { timeout: 3000, headers: { 'x-user-id': userId } },
        )
        .catch(() => null);

      if (enrollmentStatus?.is_enrolled) {
        progress = await this.enrollCourse(userId, { course_id: targetCourseId });
      } else {
        throw new NotFoundException('Học viên chưa ghi danh khóa học này');
      }
    }

    if (progress.is_baseline_established || progress.completed_lessons_count > 0 || await this.measurements.hasAssessments(userId, targetCourseId))
      throw new BadRequestException('Mốc đầu vào chỉ được ghi một lần trước khi bắt đầu học hoặc làm bài đánh giá');
    let score: number;
    let evidence: Record<string, any>;
    if (baseline_source === BaselineSource.SELF_DECLARED) {
      if (!Number.isInteger(baseline_score) || baseline_score < 10 || baseline_score > 990) throw new BadRequestException('Điểm TOEIC L&R tự khai cần trong thang 10–990');
      score = baseline_score;
      evidence = { kind: 'SELF_REPORTED', scale: 'TOEIC_LR_990', score, recorded_at: new Date(), verified: false };
    } else if (baseline_source === BaselineSource.PRE_TEST_2K && dto.attempt_id) {
      const data: any = await this.discoveryClientService.callService('exam-service', `/exams/attempts/${dto.attempt_id}/result/${encodeURIComponent(userId)}`, { timeout: 8000 });
      const attempt = data?.attempt;
      const parts = data?.part_analysis || [];
      const counts = (min: number, max: number) => parts.filter((part: any) => part.part_number >= min && part.part_number <= max).reduce((sum: number, part: any) => sum + part.total_questions, 0);
      if (!attempt || attempt.user_id !== userId || attempt.status !== 'SUBMITTED' || attempt.attempt_type !== 'FULL_TEST' || attempt.total_questions !== 200 || counts(1, 4) !== 100 || counts(5, 7) !== 100)
        throw new BadRequestException('Cần bài TOEIC L&R đầy đủ 200 câu đã nộp của chính bạn; bài luyện ngắn không dùng làm mốc TOEIC');
      const submitted = new Date(attempt.submitted_at).getTime(), enrolled = new Date(progress.enrolled_at).getTime();
      if (!Number.isFinite(submitted) || submitted > Date.now() || submitted < enrolled - 90 * 86400000) throw new BadRequestException('Mốc đầu vào cần được đo trong 90 ngày trước khi ghi danh hoặc trước khi bắt đầu học');
      const listening = attempt.listening_scaled_score, reading = attempt.reading_scaled_score;
      if (![listening, reading].every(value => Number.isFinite(value) && value >= 5 && value <= 495) || attempt.total_scaled_score !== listening + reading)
        throw new BadRequestException('Kết quả thi thử chưa có thang điểm nhất quán');
      score = listening + reading;
      evidence = { kind: 'EXAM_ATTEMPT', scale: 'TOEIC_LR_990', score, attempt_id: String(attempt._id),
        skills: { LISTENING: listening, READING: reading }, measured_at: attempt.submitted_at,
        recorded_at: new Date(), method: attempt.scoring_version === TOEIC_SCORING_VERSION ? TOEIC_SCORING_VERSION : `APP_MOCK_LR:${attempt.scoring_version || 'legacy'}`, verified: true };
    } else throw new BadRequestException('Mốc đầu vào cần bài thi thử có ID hợp lệ hoặc điểm tự khai có nhãn. Bài cuối chương do hệ thống ghi nhận riêng');
    // Atomic once-only assignment prevents two different baseline requests racing each other.
    const saved = await this.courseProgressModel.findOneAndUpdate({ _id: progress._id, is_baseline_established: false }, { $set: {
      baseline_source, baseline_score: score, baseline_skills: evidence.skills || {}, baseline_evidence: evidence,
      is_baseline_established: true, total_score_growth: null, total_growth_percentage: null,
    } }, { new: true });
    if (!saved) throw new BadRequestException('Mốc đầu vào đã được ghi nhận');
    return { message: 'Đã lưu mốc đầu vào cùng nguồn và thang điểm', baseline: evidence };
  }

  async getCourseProgress(userId: string, courseId: string) {
    const targetCourseId = await this.resolveCourseIdForUser(userId, courseId);
    let progress = await this.courseProgressModel.findOne({ user_id: userId, course_id: targetCourseId });
    if (!progress) {
      const enrollmentStatus = await this.discoveryClientService.callService<{
        is_enrolled?: boolean;
        enrolled_at?: string;
      }>(
        'course-service',
        `/courses/${targetCourseId}/enrollment-status`,
        { timeout: 3000, headers: { 'x-user-id': userId } },
      ).catch(() => null);

      if (enrollmentStatus?.is_enrolled && enrollmentStatus?.enrolled_at) {
        progress = await this.enrollCourse(userId, { course_id: targetCourseId });
      } else {
        throw new NotFoundException('Chưa tìm thấy dữ liệu tiến độ của khóa học này');
      }
    }
    return progress;
  }

  async getCourseProgressDetail(userId: string, courseId: string) {
    const targetCourseId = await this.resolveCourseIdForUser(userId, courseId);
    const enrollmentStatus = await this.discoveryClientService.callService<{
      is_enrolled?: boolean;
      is_premium?: boolean;
      role?: string;
      enrolled_at?: string;
    }>(
      'course-service',
      `/courses/${targetCourseId}/enrollment-status`,
      { timeout: 3000, headers: { 'x-user-id': userId } },
    ).catch(() => null);

    if (enrollmentStatus && enrollmentStatus.is_enrolled === false) {
      return {
        course_progress: null,
        modules_progress: [],
        completed_lesson_ids: [],
      };
    }

    let courseProgress = await this.courseProgressModel.findOne({ user_id: userId, course_id: targetCourseId });
    if (!courseProgress && enrollmentStatus?.is_enrolled && enrollmentStatus?.enrolled_at) {
      courseProgress = await this.enrollCourse(userId, { course_id: targetCourseId });
    }

    const moduleProgresses = await this.moduleProgressModel
      .find({ user_id: userId, course_id: targetCourseId })
      .sort({ order_index: 1 })
      .exec();
    const lessonRecords = await this.lessonRecordModel
      .find({ user_id: userId, course_id: targetCourseId, is_completed: true })
      .exec();

    if (courseProgress) {
      const actualCompleted = lessonRecords.length;
      if (courseProgress.completed_lessons_count !== actualCompleted) {
        courseProgress.completed_lessons_count = actualCompleted;
      }
      const totalL = courseProgress.total_lessons_count > 0 ? courseProgress.total_lessons_count : 1;
      const finalRecords = courseProgress.final_test_attempts || [];
      const passedFinal = finalRecords.some(attempt => attempt.is_passed);
      courseProgress.progress_percentage = passedFinal ? 100 : Math.min(99, Math.round((actualCompleted / totalL) * 100));
      if (finalRecords.length) {
        courseProgress.status = passedFinal ? ProgressStatus.COMPLETED : ProgressStatus.IN_PROGRESS;
        courseProgress.completed_at = passedFinal ? courseProgress.completed_at || new Date() : null;
      }
      await courseProgress.save();
    }

    const measurementReport = courseProgress ? await this.measurements.report(courseProgress) : null;
    return {
      course_progress: courseProgress ? { ...courseProgress.toObject(), total_score_growth: null, total_growth_percentage: null, measurement_report: measurementReport, measurement_summary: { internal_delta: measurementReport.internal.delta, comparable: measurementReport.internal.comparable, baseline_internal: measurementReport.internal.baseline?.score ?? null, latest_internal: measurementReport.internal.latest?.score ?? null } } : null,
      modules_progress: moduleProgresses,
      completed_lesson_ids: lessonRecords.map((r) => r.lesson_id),
    };
  }

  async getGrowthChart(userId: string, courseId: string) {
    const targetCourseId = await this.resolveCourseIdForUser(userId, courseId);
    const progress = await this.courseProgressModel.findOne({ user_id: userId, course_id: targetCourseId });
    if (!progress) {
      throw new NotFoundException('Không tìm thấy tiến độ của khóa học này');
    }

    return { course_id: targetCourseId, measurement_report: await this.measurements.report(progress),
      baseline_source: progress.baseline_source, baseline_score: progress.baseline_score,
      baseline_evidence: progress.baseline_evidence, is_baseline_established: progress.is_baseline_established,
      total_score_growth: null, total_growth_percentage: null, growth_chart_data: [] };
  }

  async completeLesson(userId: string, dto: CompleteLessonDto) {
    const { course_id, module_id, lesson_id, score, time_spent_seconds, is_completed } = dto;
    const targetCourseId = await this.resolveCourseIdForUser(userId, course_id);
    let progress = await this.courseProgressModel.findOne({ user_id: userId, course_id: targetCourseId });
    if (!progress) {
      const enrollmentStatus = await this.discoveryClientService.callService<{ is_enrolled?: boolean }>(
        'course-service',
        `/courses/${targetCourseId}/enrollment-status`,
        { timeout: 3000, headers: { 'x-user-id': userId } },
      ).catch(() => null);

      if (enrollmentStatus?.is_enrolled) {
        progress = await this.enrollCourse(userId, { course_id: targetCourseId });
      } else {
        throw new NotFoundException('Học viên chưa ghi danh khóa học này.');
      }
    }

    const targetCompleted = is_completed !== undefined ? is_completed : true;
    const safeScore = typeof score === 'number' ? Math.max(0, Math.min(100, Math.round(score))) : 100;

    let record = await this.lessonRecordModel.findOne({ user_id: userId, lesson_id });

    if (!targetCompleted) {
      if (record && record.is_completed) {
        record.is_completed = false;
        await record.save();

        if (progress.completed_lessons_count > 0) {
          progress.completed_lessons_count -= 1;
          progress.progress_percentage = progress.total_lessons_count > 0
            ? Math.round((progress.completed_lessons_count / progress.total_lessons_count) * 100)
            : 0;
          progress.last_accessed_at = new Date();
          await progress.save();
        }
      }
      return record || { message: 'Bài học chưa hoàn thành' };
    }

    const isFirstTime = !record ? true : !record.is_completed;

    // Không bắt hoàn thành theo đúng thứ tự: trong chương đã mở, học viên được xem bài bất kỳ
    // (khóa chương do bài test cuối chương quyết định). Trước đây kiểm tra "bài trước phải xong"
    // khiến server từ chối ghi tiến độ khi xem nhảy bài -> F5 mất dấu hoàn thành.

    if (!record) {
      record = await this.lessonRecordModel.create({
        user_id: userId,
        course_id: targetCourseId,
        module_id,
        lesson_id,
        is_completed: true,
        score: safeScore,
        time_spent_seconds: time_spent_seconds,
        completed_at: new Date(),
      });
    } else {
      record.is_completed = true;
      record.score = safeScore;
      record.completed_at = new Date();
      await record.save();
    }

    if (isFirstTime) {
      const progress = await this.courseProgressModel.findOne({ user_id: userId, course_id: targetCourseId });
      if (progress) {
        if (progress.total_lessons_count <= 1) {
          const curriculum = await this.getCourseCurriculumFromService(targetCourseId);
          if (curriculum?.total_lessons) {
            progress.total_lessons_count = curriculum.total_lessons;
          }
        }
        progress.completed_lessons_count = await this.lessonRecordModel.countDocuments({
          user_id: userId,
          course_id: targetCourseId,
          is_completed: true,
        });
        const totalL = progress.total_lessons_count > 0 ? progress.total_lessons_count : 1;
        progress.progress_percentage = Math.min(100, Math.round((progress.completed_lessons_count / totalL) * 100));
        if (progress.completed_lessons_count >= progress.total_lessons_count && progress.total_lessons_count > 0) {
          progress.status = ProgressStatus.COMPLETED;
          progress.completed_at = progress.completed_at || new Date();
        }
        progress.last_accessed_at = new Date();
        await progress.save();
      }

      await this.outboxService.createEvent('user_queue', 'LESSON_COMPLETED', {
        event: 'LESSON_COMPLETED',
        user_id: userId,
        course_id,
        lesson_id,
        duration_seconds: time_spent_seconds,
        timestamp: new Date().toISOString(),
      });

      this.logger.log(`Đã gửi sự kiện hoàn thành bài học: User [${userId}], Lesson [${lesson_id}]`);
    }

    return record;
  }

  async getUserProgress(userId: string) {
    const [courseProgresses, moduleProgresses, completedLessons, enrollmentsRes] = await Promise.all([
      this.courseProgressModel.find({ user_id: userId }).exec(),
      this.moduleProgressModel.find({ user_id: userId }).exec().catch(() => []),
      this.lessonRecordModel.find({ user_id: userId, is_completed: true }).exec().catch(() => []),
      this.discoveryClientService
        .callService<Array<{ _id?: string; course_id?: string }>>(
          'course-service',
          '/courses/my/enrolled',
          { timeout: 3000, headers: { 'x-user-id': userId } },
        )
        .catch(() => null),
    ]);

    const realEnrolledCourseIds = new Set<string>();
    if (Array.isArray(enrollmentsRes)) {
      for (const item of enrollmentsRes) {
        const recordId = item._id ? String(item._id) : '';
        if (item.course_id && !recordId.startsWith('vip_')) {
          realEnrolledCourseIds.add(String(item.course_id));
        }
      }
    }

    return courseProgresses.filter((cp) => {
      if (realEnrolledCourseIds.has(cp.course_id)) return true;
      const courseMods = moduleProgresses.filter((m) => m.course_id === cp.course_id);
      const completedCount = completedLessons.filter((l) => l.course_id === cp.course_id).length;
      return this.hasGenuineCourseActivity(cp, courseMods, completedCount);
    });
  }

  async getAllUserTestAttempts(userId: string, includePending = false) {
    const [courseProgresses, moduleProgresses] = await Promise.all([
      this.courseProgressModel.find({ user_id: userId, isDeleted: { $ne: true } }).lean().exec(),
      this.moduleProgressModel.find({ user_id: userId, isDeleted: { $ne: true } }).lean().exec(),
    ]);

    const attempts: Array<{
      attempt_id: string;
      test_type: string;
      course_id: string;
      module_id?: string;
      order_index?: number;
      score: number;
      correct_count: number;
      total_questions: number;
      is_passed: boolean;
      passing_score?: number;
      submitted_at: Date | string;
      skill_scores?: Record<string, number>;
      toeic_estimate?: ToeicEstimate | null;
      total_time_seconds?: number;
    }> = [];

    for (const cp of courseProgresses) {
      if (Array.isArray(cp.final_test_attempts)) {
        for (const f of cp.final_test_attempts) {
          attempts.push({
            attempt_id: f.attempt_id,
            test_type: 'final-test',
            course_id: cp.course_id,
            score: f.score,
            correct_count: f.correct_count ?? 0,
            total_questions: f.total_questions ?? 0,
            is_passed: f.is_passed,
            ...(typeof f.passing_score === 'number' ? { passing_score: f.passing_score } : {}),
            submitted_at: f.submitted_at,
            ...(f.skill_scores ? { skill_scores: f.skill_scores } : {}),
            toeic_estimate: estimateToeicScores(f.skill_scores),
          });
        }
      }
    }

    for (const mp of moduleProgresses) {
      if (Array.isArray(mp.attempts)) {
        for (const a of mp.attempts) {
          attempts.push({
            attempt_id: a.attempt_id,
            test_type: a.test_type,
            course_id: mp.course_id,
            module_id: mp.module_id,
            order_index: mp.order_index,
            score: a.score,
            correct_count: a.correct_count ?? 0,
            total_questions: a.total_questions ?? 0,
            is_passed: a.is_passed,
            ...(typeof a.passing_score === 'number' ? { passing_score: a.passing_score } : {}),
            submitted_at: a.submitted_at,
            ...(a.skill_scores ? { skill_scores: a.skill_scores } : {}),
            toeic_estimate: estimateToeicScores(a.skill_scores),
          });
        }
      }
    }

    const sessionIds = [...new Set(attempts.filter(a => /^[a-f\d]{24}$/i.test(a.attempt_id)).map(a => a.attempt_id))];
    if (sessionIds.length > 0) {
      const sessions = await this.sessionModel.find({ _id: { $in: sessionIds }, user_id: userId, isDeleted: { $ne: true } })
        .select('_id course_id module_id test_type passing_score assessment_snapshot.passing_score started_at submitted_at expires_at').lean().exec();
      type SessionPassingInfo = {
        started_at?: Date;
        submitted_at?: Date;
        expires_at?: Date;
        _id: unknown;
        course_id?: string;
        module_id?: string;
        test_type?: string;
        passing_score?: number;
        assessment_snapshot?: { passing_score?: number };
      };
      const byId = new Map<string, SessionPassingInfo>(
        (sessions as SessionPassingInfo[]).map((session) => [String(session._id), session]),
      );
      for (const attempt of attempts) {
        const session = byId.get(attempt.attempt_id);
        if (!session || session.course_id !== attempt.course_id || session.test_type !== attempt.test_type ||
          (attempt.module_id && session.module_id !== attempt.module_id)) continue;
        const passingScore = session.assessment_snapshot?.passing_score ?? session.passing_score;
        attempt.total_time_seconds = courseSessionElapsedSeconds(session);
        if (attempt.passing_score === undefined && typeof passingScore === 'number' && Number.isFinite(passingScore) && passingScore >= 0 && passingScore <= 100) {
          attempt.passing_score = passingScore;
        }
      }
    }
    attempts.sort((a, b) => new Date(b.submitted_at).getTime() - new Date(a.submitted_at).getTime());
    if (!includePending) return this.withTeacherReviews(userId, attempts);
    const pendingSessions = await this.sessionModel.find({
      user_id: userId,
      isDeleted: { $ne: true },
      status: { $in: ['AWAITING_GRADING', 'FINALIZING'] },
      submitted_at: { $ne: null },
    }).select('_id course_id module_id test_type order_index status started_at submitted_at expires_at assessment_snapshot.questions').lean().exec();
    const recorded = new Set(attempts.map(attempt => attempt.attempt_id));
    const pending = pendingSessions.filter(session => !recorded.has(String(session._id))).map(session => ({
      attempt_id: String(session._id),
      test_type: session.test_type,
      course_id: session.course_id,
      module_id: session.module_id,
      order_index: session.order_index,
      status: session.status,
      score: null,
      correct_count: null,
      total_questions: session.assessment_snapshot?.questions?.length ?? 0,
      is_passed: null,
      submitted_at: session.submitted_at,
      total_time_seconds: courseSessionElapsedSeconds(session),
    }));
    return this.withTeacherReviews(userId, [...attempts, ...pending].sort((a, b) => new Date(b.submitted_at).getTime() - new Date(a.submitted_at).getTime()));
  }

  private async withTeacherReviews<T extends { attempt_id: string; course_id: string }>(userId: string, attempts: T[]) {
    const ids = attempts.map(row => row.attempt_id).filter(id => /^[a-f\d]{24}$/i.test(id));
    if (!ids.length) return attempts.map(row => ({ ...row, teacher_review: null }));
    const [sessions, submissions] = await Promise.all([
      this.sessionModel.find({ _id: { $in: ids }, user_id: userId, isDeleted: { $ne: true } })
        .select('_id course_id teacher_id reviewed_at score_source grading_status objective_consensus_by_skill result.skill_scores').lean().exec(),
      this.skillSubmissionModel.find({ session_id: { $in: ids }, user_id: userId, isDeleted: { $ne: true },
        $or: [{ status: 'TEACHER_REVIEWED' }, { score_source: { $in: ['TEACHER_INDEPENDENT', 'TEACHER_CONSENSUS'] } }, { is_teacher_reviewed: true }] })
        .select('session_id course_id skill status score_source is_teacher_reviewed teacher_consensus_summary.finalized_at reviewed_at teacher_id').lean().exec(),
    ]);
    const byId = new Map<string, CourseTestSession>(sessions.map((session): [string, CourseTestSession] => [String(session._id), session]));
    return attempts.map(attempt => {
      const session = byId.get(attempt.attempt_id);
      const ownSession = session?.course_id === attempt.course_id ? session : undefined;
      const reviews = submissions.filter(row => row.session_id === attempt.attempt_id && row.course_id === attempt.course_id)
        .map(row => teacherReviewSummary(row, [row.skill]));
      if (ownSession) reviews.push(teacherReviewSummary(ownSession,
        Object.keys(ownSession.objective_consensus_by_skill || {})));
      return { ...attempt, teacher_review: mergeTeacherReviews(reviews) };
    });
  }

  async getCoursesExamStats(courseIds: string[]) {
    const cleanIds = Array.from(new Set(courseIds.map((id) => id.trim()).filter(Boolean)));
    const result: Record<
      string,
      {
        course_id: string;
        final_test_attempts: number;
        final_test_avg_score: number;
        modules: Array<{
          module_id: string;
          order_index?: number;
          challenge_attempts: number;
          challenge_avg_score: number;
        }>;
      }
    > = {};

    if (cleanIds.length === 0) {
      return result;
    }

    const [courseProgresses, moduleProgresses] = await Promise.all([
      this.courseProgressModel
        .find({
          course_id: { $in: cleanIds },
          final_test_attempt_id: { $exists: true, $nin: [null, ''] },
        })
        .select('course_id final_test_score final_test_attempt_id')
        .exec()
        .catch(() => []),
      this.moduleProgressModel
        .find({
          course_id: { $in: cleanIds },
          $or: [
            { challenge_taken: true },
            { challenge_attempt_id: { $exists: true, $nin: [null, ''] } },
            { challenge_score: { $gt: 0 } },
          ],
        })
        .select('course_id module_id order_index challenge_taken challenge_score')
        .exec()
        .catch(() => []),
    ]);

    const finalAcc = new Map<string, { count: number; sum: number }>();
    for (const cp of courseProgresses) {
      if (typeof cp.final_test_score === 'number' && cp.final_test_score >= 0) {
        const entry = finalAcc.get(cp.course_id) || { count: 0, sum: 0 };
        entry.count += 1;
        entry.sum += cp.final_test_score;
        finalAcc.set(cp.course_id, entry);
      }
    }

    const moduleAcc = new Map<
      string,
      Map<string, { module_id: string; order_index?: number; count: number; sum: number }>
    >();
    for (const mp of moduleProgresses) {
      const courseBucket = moduleAcc.get(mp.course_id) || new Map();
      const key = mp.module_id || `order_${mp.order_index ?? 0}`;
      const existing = courseBucket.get(key) || {
        module_id: mp.module_id,
        order_index: mp.order_index,
        count: 0,
        sum: 0,
      };
      existing.count += 1;
      existing.sum += typeof mp.challenge_score === 'number' ? mp.challenge_score : 0;
      courseBucket.set(key, existing);
      moduleAcc.set(mp.course_id, courseBucket);
    }

    for (const courseId of cleanIds) {
      const fin = finalAcc.get(courseId);
      const modBucket = moduleAcc.get(courseId);
      result[courseId] = {
        course_id: courseId,
        final_test_attempts: fin ? fin.count : 0,
        final_test_avg_score: fin && fin.count > 0 ? Math.round(fin.sum / fin.count) : 0,
        modules: modBucket
          ? Array.from(modBucket.values()).map((m) => ({
              module_id: m.module_id,
              order_index: m.order_index,
              challenge_attempts: m.count,
              challenge_avg_score: m.count > 0 ? Math.round(m.sum / m.count) : 0,
            }))
          : [],
      };
    }

    return result;
  }

  async getCourseStudentsProgress(courseId: string) {
    const courseFilter = {
      $or: [
        { course_id: courseId },
        { course_id: { $regex: new RegExp(`^${courseId}$`, 'i') } },
      ],
    };

    const [courseProgresses, moduleProgresses, lessonRecords, enrolledStudentsRes] = await Promise.all([
      this.courseProgressModel.find(courseFilter).exec().catch(() => []),
      this.moduleProgressModel.find(courseFilter).exec().catch(() => []),
      this.lessonRecordModel.find(courseFilter).exec().catch(() => []),
      this.discoveryClientService
        .callService<Array<{ user_id?: string }>>(
          'course-service',
          `/courses/${courseId}/students`,
          { timeout: 5000 },
        )
        .catch(() => null),
    ]);

    const measurementSummaries = await this.measurements.summaries(courseProgresses);

    const enrolledUserIds = new Set<string>();
    if (Array.isArray(enrolledStudentsRes)) {
      enrolledStudentsRes.forEach((e) => {
        if (e.user_id) enrolledUserIds.add(String(e.user_id));
      });
    }

    const userIdsSet = new Set<string>(enrolledUserIds);
    const candidateUserIds = new Set<string>([
      ...courseProgresses.map((c) => c.user_id),
      ...moduleProgresses.map((m) => m.user_id),
      ...lessonRecords.map((l) => l.user_id),
    ]);

    for (const uid of candidateUserIds) {
      if (!uid || userIdsSet.has(uid)) continue;
      const cp = courseProgresses.find((c) => c.user_id === uid);
      const userMods = moduleProgresses.filter((m) => m.user_id === uid);
      const completedCount = lessonRecords.filter((l) => l.user_id === uid && l.is_completed).length;
      if (this.hasGenuineCourseActivity(cp, userMods, completedCount)) {
        userIdsSet.add(uid);
      }
    }

    const curriculumData = await this.getCourseCurriculumFromService(courseId);
    const realCurriculumModules = Array.isArray(curriculumData?.curriculum) ? curriculumData.curriculum : [];
    const realTotalModules = curriculumData?.total_modules || realCurriculumModules.length || 0;
    const realTotalLessons = curriculumData?.total_lessons || 0;

    if (realTotalModules > 0) {
      await this.moduleProgressModel.deleteMany({
        course_id: courseId,
        order_index: { $gt: realTotalModules },
      }).catch(() => {});
    }

    const validModuleProgresses = realTotalModules > 0
      ? moduleProgresses.filter((m) => !m.order_index || m.order_index <= realTotalModules)
      : moduleProgresses;

    const allUserIds = Array.from(userIdsSet).filter(Boolean);
    const totalStudents = allUserIds.length;

    const userProfilesMap = new Map<string, { user_id?: string; full_name?: string; email?: string; avatar_url?: string }>();
    try {
      interface UserProfilePayload {
        user_id?: string;
        full_name?: string;
        email?: string;
        avatar_url?: string;
      }
      type UserProfileResponse = UserProfilePayload | { profile: UserProfilePayload };
      const profilesRes = await Promise.all(
        allUserIds.map((uid) =>
          this.discoveryClientService
            .callService<UserProfileResponse>(
              'user-service',
              `/users/profile/${uid}`,
              { timeout: 2000 },
            )
            .catch(() => null),
        ),
      );
      profilesRes.forEach((p, idx) => {
        if (p && typeof p === 'object') {
          const prof = 'profile' in p && p.profile ? p.profile : (p as UserProfilePayload);
          userProfilesMap.set(allUserIds[idx], prof);
        }
      });
    } catch {}

    const students = await Promise.all(
      allUserIds.map(async (uid) => {
        let cp = courseProgresses.find((c) => c.user_id === uid);
        const userMods = validModuleProgresses
          .filter((m) => m.user_id === uid)
          .sort((a, b) => (a.order_index || 0) - (b.order_index || 0));
        const userLessons = lessonRecords.filter((l) => l.user_id === uid && l.is_completed);

        const completedLessonsCount = userLessons.length;
        const totalLessonsCount = realTotalLessons > 0
          ? realTotalLessons
          : (cp?.total_lessons_count || Math.max(completedLessonsCount, 1));

        const isCourseCompleted = cp?.status === ProgressStatus.COMPLETED || completedLessonsCount >= totalLessonsCount;
        const progressPercentage = isCourseCompleted
          ? 100
          : Math.min(100, Math.round((completedLessonsCount / totalLessonsCount) * 100));

        if (!cp) {
          try {
            cp = await this.courseProgressModel.create({
              user_id: uid,
              course_id: courseId,
              total_lessons_count: totalLessonsCount,
              total_modules_count: Math.max(realTotalModules, userMods.length, 1),
              completed_lessons_count: completedLessonsCount,
              completed_modules_count: userMods.filter(m => m.status === 'COMPLETED' || m.status === 'SKIPPED_BY_CHALLENGE').length,
              progress_percentage: progressPercentage,
              status: isCourseCompleted ? ProgressStatus.COMPLETED : ProgressStatus.IN_PROGRESS,
              baseline_source: BaselineSource.NONE,
              baseline_score: 0,
              is_baseline_established: false,
              growth_chart_data: [],
            });
          } catch {}
        } else if (
          cp.total_lessons_count !== totalLessonsCount ||
          (realTotalModules > 0 && cp.total_modules_count !== realTotalModules) ||
          cp.progress_percentage > 100 ||
          (isCourseCompleted && cp.progress_percentage < 100)
        ) {
          cp.total_lessons_count = totalLessonsCount;
          if (realTotalModules > 0) cp.total_modules_count = realTotalModules;
          cp.completed_lessons_count = completedLessonsCount;
          cp.progress_percentage = progressPercentage;
          if (isCourseCompleted) cp.status = ProgressStatus.COMPLETED;
          cp.save().catch(() => {});
        }

        const uProfile = userProfilesMap.get(uid);

        return {
          user_id: uid,
          full_name: uProfile?.full_name,
          email: uProfile?.email,
          avatar_url: uProfile?.avatar_url,
          status: cp?.status || (isCourseCompleted ? ProgressStatus.COMPLETED : ProgressStatus.IN_PROGRESS),
          progress_percentage: progressPercentage,
          completed_lessons: completedLessonsCount,
          total_lessons: totalLessonsCount,
          baseline_score: cp?.baseline_score || 0,
          baseline_source: cp?.baseline_source || 'NONE',
          final_test_score: cp?.final_test_attempt_id ? cp.final_test_score : undefined,
          final_test_passed: (cp?.final_test_attempts || []).some(attempt => attempt.is_passed),
          total_score_growth: measurementSummaries.get(`${cp?.course_id}:${uid}`)?.internal_delta ?? null,
          measurement_summary: measurementSummaries.get(`${cp?.course_id}:${uid}`) || null,
          baseline_scale: cp?.baseline_evidence?.scale || 'LEGACY_UNKNOWN',
          modules_progress: userMods.map((m) => {
            const modInfo = realCurriculumModules.find(
              (cm) => cm._id?.toString() === m.module_id || cm.order_index === m.order_index
            );
            const challengeScore = typeof m.challenge_score === 'number' ? m.challenge_score : -1;
            const postMiniScore = typeof m.post_mini_score === 'number' ? m.post_mini_score : -1;
            const maxScore = Math.max(challengeScore, postMiniScore);

            return {
              module_id: m.module_id,
              title: modInfo?.title || `Chương ${m.order_index || 1}`,
              order_index: m.order_index,
              status: m.status,
              challenge_score: m.challenge_score,
              challenge_taken: m.challenge_taken,
              is_passed_by_challenge: m.is_passed_by_challenge,
              next_chapter_unlocked_at: m.next_chapter_unlocked_at,
              post_mini_score: m.post_mini_score,
              best_score: maxScore >= 0 ? maxScore : undefined,
            };
          }),
          growth_chart_data: cp?.growth_chart_data || [],
          schedule: cp?.study_schedule
            ? {
                reminder_time: cp.study_schedule.reminder_time || '20:00',
                days_of_week: cp.study_schedule.reminder_days || ['T2', 'T4', 'T6'],
                duration_minutes: cp.study_schedule.study_duration_minutes || 30,
                is_active: cp.study_schedule.is_reminder_enabled,
                consecutive_missed_sessions: cp.chapter_lock?.violation_count || 0,
                last_reminded_at: cp.study_schedule.last_step1_sent_date,
              }
            : null,
          lock_state: {
            is_locked: cp?.chapter_lock?.is_locked || false,
            violation_count: cp?.chapter_lock?.violation_count || 0,
            locked_chapter_order: cp?.chapter_lock?.locked_chapter_order || cp?.chapter_lock?.current_chapter_order || 1,
            retest_required_module_id: cp?.chapter_lock?.retest_required_module_id,
            locked_at: cp?.chapter_lock?.locked_at,
            unlocked_at: cp?.chapter_lock?.unlocked_at,
          },
          last_video_watched_at: cp?.last_video_watched_at,
          last_accessed_at: cp?.last_accessed_at || new Date(),
          created_at: cp?.created_at || new Date(),
        };
      })
    );

    const completedStudents = students.filter((s) => s.status === ProgressStatus.COMPLETED || s.progress_percentage >= 100).length;
    const avgProgress = totalStudents > 0
      ? Math.round(students.reduce((acc, curr) => acc + curr.progress_percentage, 0) / totalStudents)
      : 0;

    return {
      course_id: courseId,
      total_students: totalStudents,
      completed_students: completedStudents,
      average_progress_percentage: avgProgress,
      students,
    };
  }

  async manualUnlockChapter(userId: string, courseId: string) {
    const targetCourseId = await this.resolveCourseIdForUser(userId, courseId);
    const progress = await this.courseProgressModel.findOne({ user_id: userId, course_id: targetCourseId });
    if (!progress) {
      throw new NotFoundException('Không tìm thấy tiến độ của học viên');
    }

    if (progress.chapter_lock) {
      progress.chapter_lock.is_locked = false;
      progress.chapter_lock.violation_count = 0;
      progress.chapter_lock.unlocked_at = new Date();
      progress.chapter_lock.reason = 'Được mở khóa thủ công bởi quản trị viên';
      await progress.save();
    }

    await this.moduleProgressModel.updateMany(
      { user_id: userId, course_id: targetCourseId, is_locked_by_reminder: true },
      { $set: { is_locked_by_reminder: false } }
    );

    await this.outboxService.createEvent('notification_queue', 'COURSE_CHAPTER_UNLOCKED', {
      event: 'COURSE_CHAPTER_UNLOCKED',
      user_id: userId,
      course_id: targetCourseId,
      unlocked_chapter_order: progress.chapter_lock?.locked_chapter_order || progress.chapter_lock?.current_chapter_order,
      timestamp: new Date().toISOString(),
    });

    return {
      success: true,
      message: 'Đã mở khóa chương học và đặt lại số lần vi phạm về 0 thành công!',
      lock_state: {
        is_locked: false,
        violation_count: 0,
        locked_chapter_order: progress.chapter_lock?.locked_chapter_order || progress.chapter_lock?.current_chapter_order,
        unlocked_at: progress.chapter_lock?.unlocked_at,
      },
    };
  }

  async initializeCourseProgress(userId: string, courseId: string) {
    const targetCourseId = await this.resolveCourseIdForUser(userId, courseId);
    let progress = await this.courseProgressModel.findOne({ user_id: userId, course_id: targetCourseId });
    if (!progress) {
      const curriculum = await this.getCourseCurriculumFromService(targetCourseId).catch(() => null);
      const realTotalModules = curriculum?.total_modules || 1;
      const realTotalLessons = curriculum?.total_lessons || 0;
      progress = await this.courseProgressModel.create({
        user_id: userId,
        course_id: targetCourseId,
        total_lessons_count: realTotalLessons,
        total_modules_count: realTotalModules,
        completed_lessons_count: 0,
        completed_modules_count: 0,
        progress_percentage: 0,
        status: ProgressStatus.IN_PROGRESS,
        growth_chart_data: [],
      });

      await this.moduleProgressModel.findOneAndUpdate(
        { user_id: userId, course_id: targetCourseId, order_index: 1 },
        {
          $setOnInsert: {
            user_id: userId,
            course_id: targetCourseId,
            order_index: 1,
            status: ModuleProgressStatus.IN_PROGRESS,
            attempts: [],
          },
        },
        { upsert: true, new: true },
      );
    }
    return progress;
  }

  async handleLessonDeleted(courseId: string, remainingLessonsCount?: number) {
    const courses = await this.courseProgressModel.find({ course_id: courseId });
    for (const courseProg of courses) {
      if (typeof remainingLessonsCount === 'number') {
        courseProg.total_lessons_count = remainingLessonsCount;
      }
      const actualCompleted = await this.lessonRecordModel.countDocuments({
        user_id: courseProg.user_id,
        course_id: courseId,
        is_completed: true,
      });
      courseProg.completed_lessons_count = Math.min(actualCompleted, courseProg.total_lessons_count);
      courseProg.progress_percentage = courseProg.total_lessons_count > 0
        ? Math.min(100, Math.round((courseProg.completed_lessons_count / courseProg.total_lessons_count) * 100))
        : 0;
      await courseProg.save();
    }
  }

  async resetUserProgress(userId: string) {
    if (!userId) {
      return { success: false, message: 'Thiếu userId' };
    }
    await Promise.all([
      this.courseProgressModel.deleteMany({ user_id: userId }).exec(),
      this.moduleProgressModel.deleteMany({ user_id: userId }).exec(),
      this.lessonRecordModel.deleteMany({ user_id: userId }).exec(),
      this.skillSubmissionModel.deleteMany({ user_id: userId }).exec(),
      this.sessionModel.deleteMany({ user_id: userId }).exec(),
    ]);
    return { success: true, message: 'Đã xóa toàn bộ tiến độ học tập của người dùng thành công' };
  }
}
