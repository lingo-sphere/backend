// Controller tiếp nhận và xử lý các tuyến API HTTP cho dịch vụ đề thi tại API Gateway.

import { Body, Controller, Delete, Get, Headers, Param, Post, Put, Query } from '@nestjs/common';
import { IncomingHttpHeaders } from 'http';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import { Public, ResponseMessage, Roles, User, IUser, UserRole } from '@libs/common/src';

@Controller('exams')
export class ExamGatewayController {
  constructor(private readonly apiGatewayService: ApiGatewayService) {}

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tạo đề thi thành công')
  @Post()
  async createExam(@Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('exam', 'POST', '/exams', body, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách đề thi thành công')
  @Get()
  async getAllExams(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('exam', 'GET', `/exams${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách TOEIC Parts thành công')
  @Get('parts')
  async getToeicParts(@Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('exam', 'GET', '/exams/parts', undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tạo TOEIC Part mới thành công')
  @Post('parts')
  async createToeicPart(@Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('exam', 'POST', '/exams/parts', body, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tạo đoạn văn/bài đọc TOEIC thành công')
  @Post('passages')
  async createToeicPassage(@Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('exam', 'POST', '/exams/passages', body, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tạo câu hỏi TOEIC mới thành công')
  @Post('questions')
  async createToeicQuestion(@Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('exam', 'POST', '/exams/questions', body, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Gắn câu hỏi vào đề thi thành công')
  @Post(':id/questions')
  async addQuestionsToExam(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const customHeaders = {
      ...headers,
      ...(user?.user_id ? { 'x-user-id': user.user_id } : {}),
    };
    return this.apiGatewayService.forwardRequest('exam', 'POST', `/exams/${id}/questions`, body, customHeaders);
  }

  @Public()
  @ResponseMessage('Lấy trạng thái khóa đề thi thành công')
  @Get(':id/lock-status')
  async getExamLockStatus(@Param('id') id: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('exam', 'GET', `/exams/${id}/lock-status`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Khóa chỉnh sửa đề thi thành công')
  @Post(':id/edit-lock')
  async acquireExamEditLock(
    @Param('id') id: string,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const customHeaders = {
      ...headers,
      ...(user?.user_id ? { 'x-user-id': user.user_id } : {}),
      ...(user?.email ? { 'x-user-name': encodeURIComponent(user.email), 'x-user-email': user.email } : {}),
    };
    return this.apiGatewayService.forwardRequest('exam', 'POST', `/exams/${id}/edit-lock`, {}, customHeaders);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Mở khóa chỉnh sửa đề thi thành công')
  @Delete(':id/edit-lock')
  async releaseExamEditLock(
    @Param('id') id: string,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const customHeaders = {
      ...headers,
      ...(user?.user_id ? { 'x-user-id': user.user_id } : {}),
    };
    return this.apiGatewayService.forwardRequest('exam', 'DELETE', `/exams/${id}/edit-lock`, undefined, customHeaders);
  }

  @Public()
  @ResponseMessage('Lấy thống kê TOEIC toàn nền tảng thành công')
  @Get('analytics/overview')
  async getExamAnalyticsOverview(@Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('exam', 'GET', '/exams/analytics/overview', undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy chi tiết đề thi thành công')
  @Get(':id')
  async getExamById(@Param('id') id: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('exam', 'GET', `/exams/${id}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Cập nhật đề thi thành công')
  @Put(':id')
  async updateExam(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const customHeaders = {
      ...headers,
      ...(user?.user_id ? { 'x-user-id': user.user_id } : {}),
    };
    return this.apiGatewayService.forwardRequest('exam', 'PUT', `/exams/${id}`, body, customHeaders);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Xóa đề thi thành công')
  @Delete(':id')
  async deleteExam(@Param('id') id: string, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const customHeaders = {
      ...headers,
      ...(user?.user_id ? { 'x-user-id': user.user_id } : {}),
    };
    return this.apiGatewayService.forwardRequest('exam', 'DELETE', `/exams/${id}`, undefined, customHeaders);
  }

  @ResponseMessage('Bắt đầu làm bài thi thành công')
  @Post(':id/start')
  async startExamAttempt(@Param('id') id: string, @User() user: IUser, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('exam', 'POST', `/exams/${id}/start/${user.user_id}`, body, headers);
  }

  @ResponseMessage('Nộp bài thi & chấm điểm ETS 2024 thành công')
  @Post('attempts/:attemptId/submit')
  async submitExamAttempt(@Param('attemptId') attemptId: string, @User() user: IUser, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('exam', 'POST', `/exams/attempts/${attemptId}/submit/${user.user_id}`, body, headers);
  }

  @ResponseMessage('Đồng bộ đáp án bài thi thành công')
  @Put('attempts/:attemptId/sync-answers')
  async syncExamAnswers(
    @Param('attemptId') attemptId: string,
    @User() user: IUser,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest('exam', 'PUT', `/exams/attempts/${attemptId}/sync-answers/${user.user_id}`, body, headers);
  }

  @ResponseMessage('Lấy phiên thi đang diễn ra thành công')
  @Get(':id/active')
  async getActiveExamAttempt(
    @Param('id') id: string,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest('exam', 'GET', `/exams/${id}/active/${user.user_id}`, undefined, headers);
  }

  @ResponseMessage('Lấy chi tiết kết quả bài thi thành công')
  @Get('attempts/:attemptId/result')
  async getExamAttemptResult(@Param('attemptId') attemptId: string, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('exam', 'GET', `/exams/attempts/${attemptId}/result/${user.user_id}`, undefined, headers);
  }

  @ResponseMessage('Lấy hồ sơ năng lực TOEIC thành công')
  @Get('profile/my')
  async getMyExamProfile(@User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('exam', 'GET', `/exams/profile/my/${user.user_id}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Lấy danh sách kết quả test đầu vào thành công')
  @Get('admin/placement-attempts')
  async getAdminPlacementAttempts(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('exam', 'GET', `/exams/admin/placement-attempts${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Lấy danh sách lịch sử làm đề thi TOEIC thành công')
  @Get('admin/toeic-attempts')
  async getAdminToeicAttempts(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('exam', 'GET', `/exams/admin/toeic-attempts${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Lấy chi tiết bài làm của học viên thành công')
  @Get('admin/attempts/:attemptId/result')
  async getAdminAttemptResult(@Param('attemptId') attemptId: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('exam', 'GET', `/exams/admin/attempts/${attemptId}/result`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Lấy lịch sử làm bài thi của học viên thành công')
  @Get('admin/users/:userId/attempts')
  async getAdminUserAttempts(@Param('userId') userId: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('exam', 'GET', `/exams/admin/users/${userId}/attempts`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Cập nhật điểm bài thi của học viên thành công')
  @Put('admin/attempts/:attemptId/score')
  async updateAdminAttemptScore(
    @Param('attemptId') attemptId: string,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest('exam', 'PUT', `/exams/admin/attempts/${attemptId}/score`, body, headers);
  }

  @ResponseMessage('Lấy lịch sử làm bài thi TOEIC thành công')
  @Get('attempts/history')
  async getMyExamAttempts(@User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('exam', 'GET', `/exams/attempts/history/${user.user_id}`, undefined, headers);
  }
}
