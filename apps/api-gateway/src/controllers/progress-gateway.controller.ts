// Controller tiếp nhận và xử lý các tuyến API HTTP cho dịch vụ tiến độ học tập tại API Gateway.

import { Body, Controller, Get, Headers, Param, Post, Put, Query } from '@nestjs/common';
import { IncomingHttpHeaders } from 'http';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import { ResponseMessage, Roles, User, IUser, UserRole } from '@libs/common/src';

@Controller('progress')
export class ProgressGatewayController {
  constructor(private readonly apiGatewayService: ApiGatewayService) {}

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Get('teacher/independent/queue')
  globalIndependentQueue(@Headers() headers: IncomingHttpHeaders, @User() actor: IUser) {
    return this.apiGatewayService.forwardRequest('progress', 'GET', '/progress/teacher/independent/queue', undefined,
      { ...headers, 'x-user-id': actor.user_id, 'x-user-role': actor.role, 'x-user-email': actor.email || '' });
  }

  @Roles(UserRole.INSTRUCTOR, UserRole.ADMIN)
  @ResponseMessage('Lấy thống kê lượt thi và điểm trung bình theo nhiều khóa học thành công')
  @Get('teacher/courses/exam-stats')
  async getCoursesExamStats(
    @Query('courseIds') courseIds: string,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const qs = courseIds ? `?courseIds=${encodeURIComponent(courseIds)}` : '';
    return this.apiGatewayService.forwardRequest(
      'progress',
      'GET',
      `/progress/teacher/courses/exam-stats${qs}`,
      undefined,
      headers,
    );
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Get('teacher/independent/courses/:courseId/queue')
  independentQueue(@Param('courseId') id: string, @Headers() headers: IncomingHttpHeaders, @User() actor: IUser) {
    return this.apiGatewayService.forwardRequest('progress', 'GET', `/progress/teacher/independent/courses/${encodeURIComponent(id)}/queue`,
      undefined, { ...headers, 'x-user-id': actor.user_id, 'x-user-role': actor.role, 'x-user-email': actor.email || '' });
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Post('teacher/independent/submissions/:id/:action')
  independentSkill(@Param('id') id: string, @Param('action') action: string, @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders, @User() actor: IUser) {
    return this.apiGatewayService.forwardRequest('progress', 'POST', `/progress/teacher/independent/submissions/${encodeURIComponent(id)}/${encodeURIComponent(action)}`,
      body, { ...headers, 'x-user-id': actor.user_id, 'x-user-role': actor.role, 'x-user-email': actor.email || '' });
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Post('teacher/independent/courses/:courseId/sessions/:id/:action')
  independentSession(@Param('courseId') courseId: string, @Param('id') id: string, @Param('action') action: string,
    @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders, @User() actor: IUser) {
    return this.apiGatewayService.forwardRequest('progress', 'POST', `/progress/teacher/independent/courses/${encodeURIComponent(courseId)}/sessions/${encodeURIComponent(id)}/${encodeURIComponent(action)}`,
      body, { ...headers, 'x-user-id': actor.user_id, 'x-user-role': actor.role, 'x-user-email': actor.email || '' });
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Get('measurement-profiles')
  listMeasurementProfiles(@Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('progress', 'GET', '/progress/measurement-profiles', undefined, headers);
  }
  @Roles(UserRole.ADMIN)
  @Post('measurement-profiles')
  publishMeasurementProfile(@Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('progress', 'POST', '/progress/measurement-profiles', body, headers);
  }

  @ResponseMessage('Đăng ký khóa học thành công')
  @Post('enroll')
  async enrollCourse(
    @User() user: IUser,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest('progress', 'POST', `/progress/enroll/${user.user_id}`, body, headers);
  }

  @ResponseMessage('Thiết lập mốc năng lực ban đầu (Baseline) thành công')
  @Post('courses/:courseId/baseline')
  async establishBaseline(
    @Param('courseId') courseId: string,
    @User() user: IUser,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const userId = user?.user_id;
    return this.apiGatewayService.forwardRequest('progress', 'POST', `/progress/courses/${courseId}/baseline/${userId}`, body, headers);
  }

  @ResponseMessage('Lấy chi tiết tiến độ khóa học & các chương thành công')
  @Get('courses/:courseId/detail')
  async getCourseProgressDetail(
    @Param('courseId') courseId: string,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const userId = user?.user_id;
    if (!userId) {
      return {
        course_progress: null,
        modules_progress: [],
        completed_lesson_ids: [],
      };
    }
    return this.apiGatewayService.forwardRequest('progress', 'GET', `/progress/courses/${courseId}/detail/${userId}`, undefined, headers);
  }

  @ResponseMessage('Lấy lịch học và trạng thái khóa chương thành công')
  @Get('courses/:courseId/schedule')
  async getCourseSchedule(
    @Param('courseId') courseId: string,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const userId = user?.user_id;
    return this.apiGatewayService.forwardRequest('progress', 'GET', `/progress/courses/${courseId}/schedule/${userId}`, undefined, headers);
  }

  @ResponseMessage('Cập nhật lịch học khóa học thành công')
  @Post('courses/:courseId/schedule')
  async updateCourseSchedule(
    @Param('courseId') courseId: string,
    @User() user: IUser,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const userId = user?.user_id;
    return this.apiGatewayService.forwardRequest('progress', 'POST', `/progress/courses/${courseId}/schedule/${userId}`, body, headers);
  }

  @ResponseMessage('Ghi nhận hoạt động xem bài giảng thành công')
  @Post('courses/:courseId/heartbeat')
  async recordVideoWatch(
    @Param('courseId') courseId: string,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const userId = user?.user_id;
    return this.apiGatewayService.forwardRequest('progress', 'POST', `/progress/courses/${courseId}/heartbeat/${userId}`, {}, headers);
  }

  @ResponseMessage('Lấy biểu đồ tăng trưởng năng lực thành công')
  @Get('courses/:courseId/growth-chart')
  async getGrowthChart(
    @Param('courseId') courseId: string,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const userId = user?.user_id;
    return this.apiGatewayService.forwardRequest('progress', 'GET', `/progress/courses/${courseId}/growth-chart/${userId}`, undefined, headers);
  }

  @ResponseMessage('Nộp bài Challenge Test đầu chương thành công')
  @Post('courses/:courseId/modules/:moduleId/challenge')
  async submitModuleChallenge(
    @Param('courseId') courseId: string,
    @Param('moduleId') moduleId: string,
    @User() user: IUser,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const userId = user?.user_id;
    return this.apiGatewayService.forwardRequest('progress', 'POST', `/progress/courses/${courseId}/modules/${moduleId}/challenge/${userId}`, body, headers);
  }

  @ResponseMessage('Nộp bài Post-mini Test cuối chương thành công')
  @Post('courses/:courseId/modules/:moduleId/post-mini')
  async submitModulePostMini(
    @Param('courseId') courseId: string,
    @Param('moduleId') moduleId: string,
    @User() user: IUser,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const userId = user?.user_id;
    return this.apiGatewayService.forwardRequest('progress', 'POST', `/progress/courses/${courseId}/modules/${moduleId}/post-mini/${userId}`, body, headers);
  }

  @ResponseMessage('Nộp bài Final Test tốt nghiệp khóa học thành công')
  @Post('courses/:courseId/final-test')
  async submitCourseFinalTest(
    @Param('courseId') courseId: string,
    @User() user: IUser,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const userId = user?.user_id;
    return this.apiGatewayService.forwardRequest('progress', 'POST', `/progress/courses/${courseId}/final-test/${userId}`, body, headers);
  }

  @ResponseMessage('Khởi tạo phiên làm bài kiểm tra khóa học thành công')
  @Post('courses/:courseId/modules/:moduleId/session/start')
  async startCourseTestSession(
    @Param('courseId') courseId: string,
    @Param('moduleId') moduleId: string,
    @User() user: IUser,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const userId = user?.user_id;
    return this.apiGatewayService.forwardRequest('progress', 'POST', `/progress/courses/${courseId}/modules/${moduleId}/session/start/${userId}`, body, headers);
  }

  @ResponseMessage('Đồng bộ câu trả lời bài kiểm tra khóa học thành công')
  @Put('session/:sessionId/sync-answers')
  async syncCourseTestAnswers(
    @Param('sessionId') sessionId: string,
    @User() user: IUser,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const userId = user?.user_id;
    return this.apiGatewayService.forwardRequest('progress', 'PUT', `/progress/session/${sessionId}/sync-answers/${userId}`, body, headers);
  }

  @ResponseMessage('Lấy phiên làm bài kiểm tra đang diễn ra thành công')
  @Get('courses/:courseId/modules/:moduleId/session/active')
  async getActiveCourseTestSession(
    @Param('courseId') courseId: string,
    @Param('moduleId') moduleId: string,
    @Query('testType') testType: string,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const userId = user?.user_id;
    return this.apiGatewayService.forwardRequest('progress', 'GET', `/progress/courses/${courseId}/modules/${moduleId}/session/active/${userId}${testType ? `?testType=${testType}` : ''}`, undefined, headers);
  }

  @ResponseMessage('Hoàn thành bài học thành công')
  @Post('lessons/complete')
  async completeLesson(
    @User() user: IUser,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const userId = user?.user_id;
    return this.apiGatewayService.forwardRequest('progress', 'POST', `/progress/lessons/complete/${userId}`, body, headers);
  }

  @ResponseMessage('Lấy tiến độ học tập thành công')
  @Get('courses')
  async getMyProgress(@User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const userId = user?.user_id;
    return this.apiGatewayService.forwardRequest('progress', 'GET', `/progress/courses/${userId}`, undefined, headers);
  }

  @ResponseMessage('Lấy lịch sử làm bài kiểm tra khóa học thành công')
  @Get('test-attempts')
  async getMyTestAttempts(@User() user: IUser, @Headers() headers: IncomingHttpHeaders, @Query('include_pending') includePending?: string) {
    const userId = user?.user_id;
    return this.apiGatewayService.forwardRequest('progress', 'GET', `/progress/all-test-attempts/${userId}${includePending === 'true' ? '?include_pending=true' : ''}`, undefined, headers);
  }

  @ResponseMessage('Lấy chi tiết kết quả bài kiểm tra khóa học thành công')
  @Get('attempts/:attemptId')
  async getCourseAttemptDetail(
    @Param('attemptId') attemptId: string,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const userId = user?.user_id;
    return this.apiGatewayService.forwardRequest('progress', 'GET', `/progress/attempts/${attemptId}/${userId}`, undefined, headers);
  }

  @Roles(UserRole.INSTRUCTOR, UserRole.ADMIN)
  @ResponseMessage('Lấy danh sách tiến độ toàn bộ học viên trong khóa học thành công')
  @Get('teacher/courses/:courseId/students')
  async getCourseStudentsProgress(
    @Param('courseId') courseId: string,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest('progress', 'GET', `/progress/teacher/courses/${courseId}/students`, undefined, headers);
  }

  @Roles(UserRole.INSTRUCTOR, UserRole.ADMIN)
  @ResponseMessage('Lấy chi tiết tiến độ khóa học của học viên thành công')
  @Get('teacher/courses/:courseId/students/:userId/detail')
  async getStudentCourseProgressDetail(
    @Param('courseId') courseId: string,
    @Param('userId') userId: string,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest('progress', 'GET', `/progress/courses/${courseId}/detail/${userId}`, undefined, headers);
  }

  @ResponseMessage('AI phân tích và giải thích chi tiết câu sai thành công')
  @Post('courses/:courseId/explain-errors')
  async explainTestMistakes(
    @Param('courseId') courseId: string,
    @User() user: IUser,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const userId = user?.user_id;
    return this.apiGatewayService.forwardRequest('progress', 'POST', `/progress/courses/${courseId}/explain-errors/${userId}`, body, headers);
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Lấy dữ liệu giám sát hệ thống BetterStack thành công')
  @Get('monitoring/betterstack')
  async getBetterStackMonitoring(
    @Query() query: Record<string, string>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const queryString = new URLSearchParams(query).toString();
    const path = queryString
      ? `/progress/monitoring/betterstack?${queryString}`
      : '/progress/monitoring/betterstack';
    return this.apiGatewayService.forwardRequest('progress', 'GET', path, undefined, headers);
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Lấy dữ liệu phân tích sản phẩm PostHog thành công')
  @Get('analytics/posthog')
  async getPostHogAnalytics(
    @Query() query: Record<string, string>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const queryString = new URLSearchParams(query).toString();
    const path = queryString
      ? `/progress/analytics/posthog?${queryString}`
      : '/progress/analytics/posthog';
    return this.apiGatewayService.forwardRequest('progress', 'GET', path, undefined, headers);
  }

  @ResponseMessage('Nộp bài kiểm tra Nói (Speaking) thành công')
  @Post('courses/:courseId/speaking')
  async submitSpeakingSubmission(
    @Param('courseId') courseId: string,
    @User() user: IUser,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const userId = user?.user_id;
    const payload = {
      ...body,
      user_name: (body.user_name as string) || user.email,
      user_email: user.email,
    };
    return this.apiGatewayService.forwardRequest('progress', 'POST', `/progress/courses/${courseId}/speaking/${userId}`, payload, headers);
  }

  @Get('courses/:courseId/skills/:sessionId/:skill')
  async getSkillSubmission(
    @Param('courseId') courseId: string,
    @Param('sessionId') sessionId: string,
    @Param('skill') skill: string,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
    @Query('task') task?: string,
  ) {
    const taskIndex = Number.parseInt(task || '0', 10);
    const taskQuery = Number.isInteger(taskIndex) && taskIndex > 0 ? `?task=${taskIndex}` : '';
    return this.apiGatewayService.forwardRequest('progress', 'GET',
      `/progress/courses/${encodeURIComponent(courseId)}/skills/${encodeURIComponent(sessionId)}/${encodeURIComponent(skill)}/${encodeURIComponent(user.user_id)}${taskQuery}`, undefined, headers);
  }

  @ResponseMessage('Nộp bài kiểm tra Viết (Writing) thành công')
  @Post('courses/:courseId/writing')
  async submitWritingSubmission(
    @Param('courseId') courseId: string,
    @User() user: IUser,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const userId = user?.user_id;
    const payload = {
      ...body,
      user_name: (body.user_name as string) || user.email,
      user_email: user.email,
    };
    return this.apiGatewayService.forwardRequest('progress', 'POST', `/progress/courses/${courseId}/writing/${userId}`, payload, headers);
  }

  @Roles(UserRole.INSTRUCTOR, UserRole.ADMIN)
  @Get('teacher/courses/:courseId/grading-queue')
  gradingQueue(@Param('courseId') id: string, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('progress', 'POST',
      `/progress/teacher/courses/${encodeURIComponent(id)}/grading-queue`,
      {}, { ...headers, 'x-user-id': user.user_id, 'x-user-role': user.role, 'x-user-email': user.email || '' });
  }

  @Roles(UserRole.INSTRUCTOR, UserRole.ADMIN)
  @Post('teacher/submissions/:submissionId/claim')
  claimSubmission(@Param('submissionId') id: string, @User() user: IUser,
    @Body() body: { release?: boolean; expected_revision?: number }, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('progress', 'POST',
      `/progress/teacher/submissions/${encodeURIComponent(id)}/claim`, {
        release: body.release === true,
        expected_revision: body.expected_revision,
      }, { ...headers, 'x-user-id': user.user_id, 'x-user-role': user.role, 'x-user-email': user.email || '' });
  }

  @Roles(UserRole.INSTRUCTOR, UserRole.ADMIN)
  @ResponseMessage('Lấy danh sách bài nộp kỹ năng của khóa học thành công')
  @Get('teacher/courses/:courseId/submissions')
  async getCourseSubmissions(
    @Param('courseId') courseId: string,
    @Query() query: Record<string, string>,
    @Headers() headers: IncomingHttpHeaders,
    @User() actor: IUser,
  ) {
    const queryString = new URLSearchParams(query).toString();
    const path = queryString
      ? `/progress/teacher/courses/${courseId}/submissions?${queryString}`
      : `/progress/teacher/courses/${courseId}/submissions`;
    return this.apiGatewayService.forwardRequest('progress', 'GET', path, undefined, { ...headers, 'x-user-id': actor.user_id, 'x-user-role': actor.role, 'x-user-email': actor.email || '' });
  }

  @Roles(UserRole.INSTRUCTOR, UserRole.ADMIN)
  @Get('teacher/courses/:courseId/test-sessions')
  getCourseTestSessions(
    @Param('courseId') courseId: string,
    @Headers() headers: IncomingHttpHeaders,
    @User() actor: IUser,
  ) {
    return this.apiGatewayService.forwardRequest('progress', 'GET',
      `/progress/teacher/courses/${encodeURIComponent(courseId)}/test-sessions`, undefined, { ...headers, 'x-user-id': actor.user_id, 'x-user-role': actor.role, 'x-user-email': actor.email || '' });
  }

  @Roles(UserRole.INSTRUCTOR, UserRole.ADMIN)
  @Get('teacher/courses/:courseId/test-sessions/:sessionId')
  getCourseTestSession(
    @Param('courseId') courseId: string,
    @Param('sessionId') sessionId: string,
    @Headers() headers: IncomingHttpHeaders,
    @User() actor: IUser,
  ) {
    return this.apiGatewayService.forwardRequest('progress', 'GET',
      `/progress/teacher/courses/${encodeURIComponent(courseId)}/test-sessions/${encodeURIComponent(sessionId)}`, undefined, { ...headers, 'x-user-id': actor.user_id, 'x-user-role': actor.role, 'x-user-email': actor.email || '' });
  }

  @Roles(UserRole.INSTRUCTOR, UserRole.ADMIN)
  @ResponseMessage('Cập nhật điểm và nhận xét bài kiểm tra khóa học thành công')
  @Post('teacher/courses/:courseId/test-sessions/:sessionId/review')
  async reviewCourseTestSession(
    @Param('courseId') courseId: string,
    @Param('sessionId') sessionId: string,
    @User() user: IUser,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const payload = {
      ...body,
      teacher_id: user.user_id,
      teacher_role: user.role,
      teacher_name: user.email ? user.email.split('@')[0] : user.user_id,
    };
    return this.apiGatewayService.forwardRequest(
      'progress',
      'POST',
      `/progress/teacher/courses/${encodeURIComponent(courseId)}/test-sessions/${encodeURIComponent(sessionId)}/review`,
      payload,
      headers,
    );
  }

  @Roles(UserRole.INSTRUCTOR, UserRole.ADMIN)
  @ResponseMessage('Giáo viên duyệt và sửa điểm bài làm thành công')
  @Post('teacher/submissions/:submissionId/review')
  async teacherReviewSubmission(
    @Param('submissionId') submissionId: string,
    @User() user: IUser,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const payload = {
      ...body,
      teacher_id: user.user_id,
      teacher_role: user.role,
      teacher_name: user.email ? user.email.split('@')[0] : user.user_id,
    };
    return this.apiGatewayService.forwardRequest('progress', 'POST', `/progress/teacher/submissions/${submissionId}/review`, payload, { ...headers, 'x-user-id': user.user_id, 'x-user-role': user.role, 'x-user-email': user.email || '' });
  }

  @Roles(UserRole.INSTRUCTOR, UserRole.ADMIN)
  @ResponseMessage('Mở khóa thủ công chương học cho học viên thành công')
  @Post('courses/:courseId/manual-unlock/:userId')
  async manualUnlockChapter(
    @Param('courseId') courseId: string,
    @Param('userId') userId: string,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest('progress', 'POST', `/progress/courses/${courseId}/manual-unlock/${userId}`, {}, headers);
  }
}
