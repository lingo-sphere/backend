// Controller tiếp nhận và xử lý các tuyến API HTTP cho dịch vụ progress-service.

import { BadRequestException, Body, Controller, ForbiddenException, Get, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import { IUser, JwtAuthGuard, User } from '@libs/common/src';
import { ProgressServiceService } from '@apps/progress-service/src/progress-service.service';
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
import { UpdateCourseScheduleDto } from '@apps/progress-service/src/dto/course-schedule.dto';

@Controller('progress')
export class ProgressServiceController {
  constructor(private readonly progressServiceService: ProgressServiceService) {}

  @Get('teacher/courses/:courseId/test-sessions')
  getCourseTestSessions(@Param('courseId') courseId: string) {
    return this.progressServiceService.getCourseTestSessions(courseId);
  }

  @Get('teacher/courses/:courseId/test-sessions/:sessionId')
  getCourseTestSession(@Param('courseId') courseId: string, @Param('sessionId') sessionId: string) {
    return this.progressServiceService.getCourseTestSession(courseId, sessionId);
  }

  @Post('teacher/courses/:courseId/test-sessions/:sessionId/review')
  reviewCourseTestSession(
    @Param('courseId') courseId: string,
    @Param('sessionId') sessionId: string,
    @Body() dto: ReviewCourseTestSessionDto & { teacher_id?: string; teacher_name?: string },
  ) {
    const teacherId = dto.teacher_id || 'admin';
    const teacherName = dto.teacher_name || 'Quản trị viên';
    return this.progressServiceService.reviewCourseTestSession(courseId, sessionId, teacherId, teacherName, dto);
  }

  @Get('courses/:courseId/schedule/:userId')
  async getCourseSchedule(
    @Param('courseId') courseId: string,
    @Param('userId') userId: string,
  ) {
    return this.progressServiceService.getCourseSchedule(userId, courseId);
  }

  @Post('courses/:courseId/schedule/:userId')
  async updateCourseSchedule(
    @Param('courseId') courseId: string,
    @Param('userId') userId: string,
    @Body() dto: UpdateCourseScheduleDto,
  ) {
    return this.progressServiceService.updateCourseSchedule(userId, courseId, dto);
  }

  @Post('courses/:courseId/heartbeat/:userId')
  async recordVideoWatch(
    @Param('courseId') courseId: string,
    @Param('userId') userId: string,
  ) {
    return this.progressServiceService.recordVideoWatch(userId, courseId);
  }

  @Post('enroll/:userId')
  async enrollCourse(@Param('userId') userId: string, @Body() dto: EnrollCourseDto) {
    return this.progressServiceService.enrollCourse(userId, dto);
  }

  @Post('courses/:courseId/baseline/:userId')
  @UseGuards(JwtAuthGuard)
  async establishBaseline(
    @Param('courseId') courseId: string,
    @Param('userId') userId: string,
    @Body() dto: EstablishBaselineDto,
    @User() actor: IUser,
  ) {
    if (actor.user_id !== userId) throw new ForbiddenException('Chỉ được thiết lập mốc của chính bạn');
    return this.progressServiceService.establishBaseline(userId, courseId, dto);
  }

  @Get('courses/:courseId/detail/:userId')
  async getCourseProgressDetail(
    @Param('courseId') courseId: string,
    @Param('userId') userId: string,
  ) {
    return this.progressServiceService.getCourseProgressDetail(userId, courseId);
  }

  @Get('courses/:courseId/growth-chart/:userId')
  @UseGuards(JwtAuthGuard)
  async getGrowthChart(
    @Param('courseId') courseId: string,
    @Param('userId') userId: string,
    @User() actor: IUser,
  ) {
    if (actor.user_id !== userId && actor.role !== 'ADMIN') throw new ForbiddenException('Không có quyền xem báo cáo của học viên này');
    return this.progressServiceService.getGrowthChart(userId, courseId);
  }

  @Post('courses/:courseId/modules/:moduleId/challenge/:userId')
  async submitModuleChallenge(
    @Param('courseId') courseId: string,
    @Param('moduleId') moduleId: string,
    @Param('userId') userId: string,
    @Body() dto: SubmitChallengeDto,
  ) {
    return this.progressServiceService.submitModuleChallenge(userId, courseId, moduleId, dto);
  }

  @Post('courses/:courseId/modules/:moduleId/post-mini/:userId')
  async submitModulePostMini(
    @Param('courseId') courseId: string,
    @Param('moduleId') moduleId: string,
    @Param('userId') userId: string,
    @Body() dto: SubmitPostMiniDto,
  ) {
    return this.progressServiceService.submitModulePostMini(userId, courseId, moduleId, dto);
  }

  @Post('courses/:courseId/final-test/:userId')
  async submitCourseFinalTest(
    @Param('courseId') courseId: string,
    @Param('userId') userId: string,
    @Body() dto: SubmitFinalTestDto,
  ) {
    return this.progressServiceService.submitCourseFinalTest(userId, courseId, dto);
  }

  @Post('courses/:courseId/modules/:moduleId/session/start/:userId')
  async startCourseTestSession(
    @Param('courseId') courseId: string,
    @Param('moduleId') moduleId: string,
    @Param('userId') userId: string,
    @Body() dto: StartCourseTestSessionDto,
  ) {
    return this.progressServiceService.startCourseTestSession(userId, courseId, moduleId, dto);
  }

  @Put('session/:sessionId/sync-answers/:userId')
  async syncCourseTestAnswers(
    @Param('sessionId') sessionId: string,
    @Param('userId') userId: string,
    @Body() dto: SyncCourseTestAnswersDto,
  ) {
    return this.progressServiceService.syncCourseTestAnswers(sessionId, userId, dto);
  }

  @Get('courses/:courseId/modules/:moduleId/session/active/:userId')
  async getActiveCourseTestSession(
    @Param('courseId') courseId: string,
    @Param('moduleId') moduleId: string,
    @Param('userId') userId: string,
    @Query('testType') testType?: string,
  ) {
    return this.progressServiceService.getActiveCourseTestSession(userId, courseId, moduleId, testType);
  }

  @Post('lessons/complete/:userId')
  async completeLesson(@Param('userId') userId: string, @Body() dto: CompleteLessonDto) {
    return this.progressServiceService.completeLesson(userId, dto);
  }

  @Get('courses/:userId')
  async getUserProgress(@Param('userId') userId: string) {
    return this.progressServiceService.getUserProgress(userId);
  }

  @Get('all-test-attempts/:userId')
  async getAllUserTestAttempts(@Param('userId') userId: string) {
    return this.progressServiceService.getAllUserTestAttempts(userId);
  }

  @Get('attempts/:attemptId/:userId')
  async getCourseAttemptDetail(
    @Param('attemptId') attemptId: string,
    @Param('userId') userId: string,
  ) {
    return this.progressServiceService.getCourseAttemptDetail(userId, attemptId);
  }

  @Get('teacher/courses/:courseId/students')
  async getCourseStudentsProgress(@Param('courseId') courseId: string) {
    return this.progressServiceService.getCourseStudentsProgress(courseId);
  }

  @Post('courses/:courseId/explain-errors/:userId')
  async explainTestMistakes(
    @Param('userId') userId: string,
    @Param('courseId') courseId: string,
    @Body() dto: ExplainTestMistakesDto,
  ) {
    return this.progressServiceService.explainTestMistakes(userId, courseId, dto);
  }

  @Get('monitoring/betterstack')
  async getBetterStackMonitoring(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('level') level?: string,
  ) {
    const pageNum = Math.max(1, parseInt(page || '1', 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit || '10', 10) || 10));
    return this.progressServiceService.getBetterStackMonitoring(pageNum, limitNum, search, level);
  }

  @Get('analytics/posthog')
  async getPostHogAnalytics(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
  ) {
    const pageNum = Math.max(1, parseInt(page || '1', 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit || '10', 10) || 10));
    return this.progressServiceService.getPostHogAnalytics(pageNum, limitNum, search);
  }

  @Post('courses/:courseId/speaking/:userId')
  async submitSpeakingSubmission(
    @Param('courseId') courseId: string,
    @Param('userId') userId: string,
    @Body() dto: SubmitSpeakingDto,
  ) {
    return this.progressServiceService.submitSpeakingSubmission(userId, courseId, dto);
  }

  @Post('courses/:courseId/writing/:userId')
  async submitWritingSubmission(
    @Param('courseId') courseId: string,
    @Param('userId') userId: string,
    @Body() dto: SubmitWritingDto,
  ) {
    return this.progressServiceService.submitWritingSubmission(userId, courseId, dto);
  }

  @Get('teacher/courses/:courseId/submissions')
  async getCourseSubmissions(
    @Param('courseId') courseId: string,
    @Query('moduleId') moduleId?: string,
    @Query('userId') userId?: string,
  ) {
    return this.progressServiceService.getCourseSubmissions(courseId, moduleId, userId);
  }

  @Post('teacher/submissions/:submissionId/review')
  async teacherReviewSubmission(
    @Param('submissionId') submissionId: string,
    @Body() dto: TeacherReviewSubmissionDto & { teacher_id?: string; teacher_name?: string },
  ) {
    if (!dto.teacher_id) {
      throw new BadRequestException('teacher_id không được để trống');
    }
    const teacherId = dto.teacher_id;
    const teacherName = dto.teacher_name || dto.teacher_id;
    return this.progressServiceService.teacherReviewSubmission(submissionId, teacherId, teacherName, dto);
  }

  @Post('courses/:courseId/manual-unlock/:userId')
  async manualUnlockChapter(
    @Param('courseId') courseId: string,
    @Param('userId') userId: string,
  ) {
    return this.progressServiceService.manualUnlockChapter(userId, courseId);
  }

  @Post('admin/users/:userId/reset')
  async resetUserData(@Param('userId') userId: string) {
    return this.progressServiceService.resetUserData(userId);
  }
}
