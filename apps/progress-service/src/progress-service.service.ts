// Facade Service điều phối toàn bộ các dịch vụ con về tiến độ học, đánh giá, kỹ năng, lộ trình và phân tích.

import { Injectable } from '@nestjs/common';
import { EnrollCourseDto } from '@apps/progress-service/src/dto/enroll-course.dto';
import { CompleteLessonDto } from '@apps/progress-service/src/dto/complete-lesson.dto';
import { EstablishBaselineDto } from '@apps/progress-service/src/dto/establish-baseline.dto';
import { SubmitChallengeDto } from '@apps/progress-service/src/dto/submit-challenge.dto';
import { SubmitPostMiniDto } from '@apps/progress-service/src/dto/submit-post-mini.dto';
import { SubmitFinalTestDto } from '@apps/progress-service/src/dto/submit-final-test.dto';
import { ExplainTestMistakesDto } from '@apps/progress-service/src/dto/explain-mistakes.dto';
import { SubmitSpeakingDto, SubmitWritingDto, TeacherReviewSubmissionDto } from '@apps/progress-service/src/dto/skill-submission.dto';
import { CourseProgressService } from '@apps/progress-service/src/services/course-progress.service';
import { AssessmentProgressService } from '@apps/progress-service/src/services/assessment-progress.service';
import { SkillSubmissionService } from '@apps/progress-service/src/services/skill-submission.service';
import { RoadmapProgressService } from '@apps/progress-service/src/services/roadmap-progress.service';
import { ProgressAnalyticsService } from '@apps/progress-service/src/services/progress-analytics.service';
import { CourseScheduleService } from '@apps/progress-service/src/services/course-schedule.service';
import { UpdateCourseScheduleDto } from '@apps/progress-service/src/dto/course-schedule.dto';

@Injectable()
export class ProgressServiceService {
  constructor(
    private readonly courseProgressService: CourseProgressService,
    private readonly assessmentProgressService: AssessmentProgressService,
    private readonly skillSubmissionService: SkillSubmissionService,
    private readonly roadmapProgressService: RoadmapProgressService,
    private readonly progressAnalyticsService: ProgressAnalyticsService,
    private readonly courseScheduleService: CourseScheduleService,
  ) {}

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

  async completeLesson(userId: string, dto: CompleteLessonDto) {
    return this.courseProgressService.completeLesson(userId, dto);
  }

  async getUserProgress(userId: string) {
    return this.courseProgressService.getUserProgress(userId);
  }

  async getAllUserTestAttempts(userId: string) {
    return this.courseProgressService.getAllUserTestAttempts(userId);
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

  async getCourseSubmissions(courseId: string, moduleId?: string, userId?: string) {
    return this.skillSubmissionService.getCourseSubmissions(courseId, moduleId, userId);
  }

  async teacherReviewSubmission(
    submissionId: string,
    teacherId: string,
    teacherName: string,
    dto: TeacherReviewSubmissionDto,
  ) {
    return this.skillSubmissionService.teacherReviewSubmission(submissionId, teacherId, teacherName, dto);
  }

  async enrollRoadmap(userId: string, dto: {
    roadmap_id: string;
    roadmap_title?: string;
    baseline_score?: Record<string, unknown>;
    target_score?: number;
  }) {
    return this.roadmapProgressService.enrollRoadmap(userId, dto);
  }

  async getUserRoadmapProgress(userId: string, roadmapId?: string) {
    return this.roadmapProgressService.getUserRoadmapProgress(userId, roadmapId);
  }

  async recordCheckpointResult(userId: string, dto: {
    roadmap_id: string;
    stage_order: number;
    course_id: string;
    checkpoint_score: number;
    total_questions?: number;
    correct_count?: number;
  }) {
    return this.roadmapProgressService.recordCheckpointResult(userId, dto);
  }

  async manualUnlockChapter(userId: string, courseId: string) {
    return this.courseProgressService.manualUnlockChapter(userId, courseId);
  }

  async resetUserData(userId: string) {
    return this.courseProgressService.resetUserProgress(userId);
  }
}
