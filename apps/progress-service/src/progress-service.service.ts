// Facade Service điều phối toàn bộ các dịch vụ con về tiến độ học, đánh giá, kỹ năng và phân tích.

import { Injectable, Optional } from '@nestjs/common';
import { IndependentGradingService } from '@libs/common/src/independent-grading/independent-grading.service';
import { EnrollCourseDto } from '@apps/progress-service/src/dto/enroll-course.dto';
import { CompleteLessonDto } from '@apps/progress-service/src/dto/complete-lesson.dto';
import { EstablishBaselineDto } from '@apps/progress-service/src/dto/establish-baseline.dto';
import { SubmitChallengeDto } from '@apps/progress-service/src/dto/submit-challenge.dto';
import { SubmitPostMiniDto } from '@apps/progress-service/src/dto/submit-post-mini.dto';
import { SubmitFinalTestDto } from '@apps/progress-service/src/dto/submit-final-test.dto';
import { ExplainTestMistakesDto } from '@apps/progress-service/src/dto/explain-mistakes.dto';
import { StartCourseTestSessionDto } from '@apps/progress-service/src/dto/start-course-test-session.dto';
import { ReviewCourseTestSessionDto } from '@apps/progress-service/src/dto/review-course-test-session.dto';
import { SyncCourseTestAnswersDto } from '@apps/progress-service/src/dto/sync-course-test-answers.dto';
import { SubmitSpeakingDto, SubmitWritingDto, TeacherReviewSubmissionDto } from '@apps/progress-service/src/dto/skill-submission.dto';
import { CourseProgressService } from '@apps/progress-service/src/services/course-progress.service';
import { AssessmentProgressService } from '@apps/progress-service/src/services/assessment-progress.service';
import { SkillSubmissionService } from '@apps/progress-service/src/services/skill-submission.service';
import { ProgressAnalyticsService } from '@apps/progress-service/src/services/progress-analytics.service';
import { CourseScheduleService } from '@apps/progress-service/src/services/course-schedule.service';
import { UpdateCourseScheduleDto } from '@apps/progress-service/src/dto/course-schedule.dto';

@Injectable()
export class ProgressServiceService {
  constructor(
    private readonly courseProgressService: CourseProgressService,
    private readonly assessmentProgressService: AssessmentProgressService,
    private readonly skillSubmissionService: SkillSubmissionService,
    private readonly progressAnalyticsService: ProgressAnalyticsService,
    private readonly courseScheduleService: CourseScheduleService,
    @Optional() private readonly independent?: IndependentGradingService,
  ) {}

  async getCourseTestSessions(courseId: string, actor?: any) {
    if (actor) await this.skillSubmissionService.authorizeIndependentCourse(courseId, actor);
    const rows = await this.assessmentProgressService.getCourseTestSessions(courseId);
    return actor && this.independent ? this.independent.protectLegacyRows(rows, actor.user_id, row => `COURSE_SESSION:${row._id}`) : rows;
  }

  async getCourseTestSession(courseId: string, sessionId: string, actor?: any) {
    if (actor) {
      await this.skillSubmissionService.authorizeIndependentCourse(courseId, actor);
    }
    const session = await this.assessmentProgressService.getCourseTestSession(courseId, sessionId);
    if (actor) {
      if (session.raw_questions?.length) await this.independent?.legacyAiAccess(`COURSE_SESSION:${sessionId}`, actor.user_id);
      await this.skillSubmissionService.markSessionLegacyExposure(sessionId, actor.user_id);
    }
    return session;
  }

  async reviewCourseTestSession(
    courseId: string,
    sessionId: string,
    teacherId: string,
    teacherName: string,
    dto: ReviewCourseTestSessionDto,
    actor?: { user_id: string; role: string },
  ) {
    if (actor) {
      await this.skillSubmissionService.assertCourseTeacher(courseId, actor);
    }
    return this.assessmentProgressService.reviewCourseTestSession(courseId, sessionId, teacherId, teacherName, dto);
  }

  async getCourseSchedule(userId: string, courseId: string) {
    return this.courseScheduleService.getCourseSchedule(userId, courseId);
  }

  async updateCourseSchedule(userId: string, courseId: string, dto: UpdateCourseScheduleDto) {
    return this.courseScheduleService.updateCourseSchedule(userId, courseId, dto);
  }

  async recordVideoWatch(userId: string, courseId: string) {
    return this.courseScheduleService.recordVideoWatch(userId, courseId);
  }

  async enrollCourse(userId: string, dto: EnrollCourseDto) {
    return this.courseProgressService.enrollCourse(userId, dto);
  }

  async establishBaseline(userId: string, courseId: string, dto: EstablishBaselineDto) {
    return this.courseProgressService.establishBaseline(userId, courseId, dto);
  }

  async getCourseProgressDetail(userId: string, courseId: string) {
    return this.courseProgressService.getCourseProgressDetail(userId, courseId);
  }

  async getGrowthChart(userId: string, courseId: string) {
    return this.courseProgressService.getGrowthChart(userId, courseId);
  }

  async submitModuleChallenge(userId: string, courseId: string, moduleId: string, dto: SubmitChallengeDto) {
    return this.assessmentProgressService.submitModuleChallenge(userId, courseId, moduleId, dto);
  }

  async submitModulePostMini(userId: string, courseId: string, moduleId: string, dto: SubmitPostMiniDto) {
    return this.assessmentProgressService.submitModulePostMini(userId, courseId, moduleId, dto);
  }

  async submitCourseFinalTest(userId: string, courseId: string, dto: SubmitFinalTestDto) {
    return this.assessmentProgressService.submitCourseFinalTest(userId, courseId, dto);
  }

  async startCourseTestSession(
    userId: string,
    courseId: string,
    moduleId: string,
    dto: StartCourseTestSessionDto,
  ) {
    return this.assessmentProgressService.startCourseTestSession(userId, courseId, moduleId, dto);
  }

  async syncCourseTestAnswers(
    sessionId: string,
    userId: string,
    dto: SyncCourseTestAnswersDto,
  ) {
    return this.assessmentProgressService.syncCourseTestAnswers(sessionId, userId, dto);
  }

  async getActiveCourseTestSession(
    userId: string,
    courseId: string,
    moduleId?: string,
    testType?: string,
  ) {
    return this.assessmentProgressService.getActiveCourseTestSession(userId, courseId, moduleId, testType);
  }

  async completeLesson(userId: string, dto: CompleteLessonDto) {
    return this.courseProgressService.completeLesson(userId, dto);
  }

  async getUserProgress(userId: string) {
    return this.courseProgressService.getUserProgress(userId);
  }

  async getAllUserTestAttempts(userId: string, includePending = false) {
    return this.courseProgressService.getAllUserTestAttempts(userId, includePending);
  }

  async getCoursesExamStats(courseIds: string[]) {
    return this.courseProgressService.getCoursesExamStats(courseIds);
  }

  async getCourseStudentsProgress(courseId: string) {
    return this.courseProgressService.getCourseStudentsProgress(courseId);
  }

  async explainTestMistakes(userId: string, courseId: string, dto: ExplainTestMistakesDto) {
    return this.assessmentProgressService.explainTestMistakes(userId, courseId, dto);
  }

  async getCourseAttemptDetail(userId: string, attemptId: string) {
    return this.assessmentProgressService.getCourseAttemptDetail(userId, attemptId);
  }

  async getBetterStackMonitoring(
    page: number = 1,
    limit: number = 10,
    search: string = '',
    level: string = 'ALL',
  ) {
    return this.progressAnalyticsService.getBetterStackMonitoring(page, limit, search, level);
  }

  async getPostHogAnalytics(
    page: number = 1,
    limit: number = 10,
    search: string = '',
  ) {
    return this.progressAnalyticsService.getPostHogAnalytics(page, limit, search);
  }

  async submitSpeakingSubmission(userId: string, courseId: string, dto: SubmitSpeakingDto) {
    return this.skillSubmissionService.submitSpeakingSubmission(userId, courseId, dto);
  }

  async submitWritingSubmission(userId: string, courseId: string, dto: SubmitWritingDto) {
    return this.skillSubmissionService.submitWritingSubmission(userId, courseId, dto);
  }

  gradingQueue(courseId: string, actor: any) { return this.skillSubmissionService.gradingQueue(courseId, actor); }
  claimSubmission(id: string, actor: any, release = false, expectedRevision?: number) { return this.skillSubmissionService.claimSubmission(id, actor, release, expectedRevision); }

  async getCourseSubmissions(courseId: string, moduleId?: string, userId?: string, actor?: any) {
    return this.skillSubmissionService.getCourseSubmissions(courseId, moduleId, userId, actor);
  }

  async getSkillSubmission(userId: string, courseId: string, sessionId: string, skill: string, taskIndex = 0) {
    return this.skillSubmissionService.getSkillSubmission(userId, courseId, sessionId, skill, taskIndex);
  }

  async teacherReviewSubmission(
    submissionId: string,
    teacherId: string,
    teacherName: string,
    dto: TeacherReviewSubmissionDto,
    actorRole?: string,
  ) {
    return this.skillSubmissionService.teacherReviewSubmission(submissionId, teacherId, teacherName, dto, actorRole);
  }

  async manualUnlockChapter(userId: string, courseId: string) {
    return this.courseProgressService.manualUnlockChapter(userId, courseId);
  }

  async getActiveCourseTestSessionsSummary(courseId: string) {
    return this.assessmentProgressService.getActiveCourseTestSessionsSummary(courseId);
  }

  async getBatchActiveCourseTestSessions(courseIds: string[]) {
    return this.assessmentProgressService.getBatchActiveCourseTestSessions(courseIds);
  }

  async resetUserData(userId: string) {
    return this.courseProgressService.resetUserProgress(userId);
  }
}
