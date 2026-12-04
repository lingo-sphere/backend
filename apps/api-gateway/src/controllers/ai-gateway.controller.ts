// Controller tiếp nhận và xử lý các tuyến API HTTP cho dịch vụ ai-gateway.

import { Body, Controller, Get, Headers, Param, Post, Put, Query } from '@nestjs/common';
import { IncomingHttpHeaders } from 'http';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import { ResponseMessage, User, IUser, Public, Roles, UserRole } from '@libs/common/src';

@Controller('ai')
export class AiGatewayController {
  constructor(private readonly apiGatewayService: ApiGatewayService) {}

  @ResponseMessage('Lấy hạn mức sử dụng Gia sư AI thành công')
  @Get('quota')
  async getAiQuota(@User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const userId = user?.user_id;
    return this.apiGatewayService.forwardRequest('ai', 'GET', `/ai/quota/${userId}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN)
  @Get('admin/performance-logs')
  performanceLogs(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('ai', 'GET', `/ai/admin/performance-logs?${new URLSearchParams(query)}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN)
  @Post('admin/performance-logs/:executionId/review')
  performanceTeacherReview(@Param('executionId') id: string, @Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('ai', 'POST', `/ai/admin/performance-logs/${encodeURIComponent(id)}/review`, { ...body, reviewer_id: user.user_id }, headers);
  }

  @Roles(UserRole.ADMIN)
  @Get('admin/usage-logs')
  @ResponseMessage('Lấy nhật ký sử dụng AI thành công')
  usageLogs(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    const search = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('ai', 'GET', `/ai/admin/usage-logs?${search}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN)
  @Get('admin/azure-speech/usage-logs')
  @ResponseMessage('Lấy nhật ký Azure Speech thành công')
  azureSpeechUsageLogs(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('ai', 'GET', `/ai/admin/azure-speech/usage-logs?${new URLSearchParams(query)}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy thống kê chỉ số mô hình AI toàn sàn thành công')
  @Get('analytics/metrics')
  async getAiAnalyticsMetrics(@Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('ai', 'GET', '/ai/analytics/metrics', undefined, headers);
  }

  @ResponseMessage('Trò chuyện với Gia sư AI thành công')
  @Post('chat')
  async chatWithAi(
    @User() user: IUser,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const userId = user?.user_id;
    const path = userId ? `/ai/chat/${userId}` : '/ai/chat';
    return this.apiGatewayService.forwardRequest('ai', 'POST', path, body, headers);
  }

  @ResponseMessage('Sinh nội dung AI thành công')
  @Post('generate')
  async generateAiText(@Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('ai', 'POST', '/ai/generate', body, headers);
  }

  @ResponseMessage('Đánh giá bài làm bằng AI thành công')
  @Post('evaluations/evaluate')
  async evaluateAiSubmission(@User() user: IUser, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('ai', 'POST', `/ai/evaluations/evaluate/${user.user_id}`, body, { ...headers, 'x-ai-source-service': 'DIRECT' });
  }

  @ResponseMessage('Giải thích chi tiết câu sai bằng AI thành công')
  @Post('evaluations/explain-test-errors')
  async explainTestErrors(@User() user: IUser, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('ai', 'POST', `/ai/evaluations/explain-test-errors/${user.user_id}`, body, { ...headers, 'x-ai-source-service': 'DIRECT' });
  }

  @ResponseMessage('Lấy chủ đề gợi ý viết nhật ký hôm nay thành công')
  @Get('writing/daily-prompt')
  async getDailyJournalPrompt(@Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('ai', 'GET', '/ai/writing/daily-prompt', undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('AI sinh câu hỏi trắc nghiệm cho giáo viên thành công')
  @Post('teacher/generate-quiz')
  async generateQuizForTeacher(@User() user: IUser, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('ai', 'POST', `/ai/teacher/generate-quiz/${user.user_id}`, body, headers);
  }

  @ResponseMessage('AI sinh câu hỏi luyện đề theo chủ đề thành công')
  @Post('generate-topic-questions')
  async generateTopicQuestions(@User() user: IUser, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('ai', 'POST', `/ai/generate-topic-questions/${user.user_id}`, body, headers);
  }

  @ResponseMessage('Lấy lịch sử đánh giá AI thành công')
  @Get('evaluations/my')
  async getMyAiEvaluations(@User() user: IUser, @Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('ai', 'GET', `/ai/evaluations/my/${user.user_id}${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @ResponseMessage('Tạo gợi ý học tập AI thành công')
  @Post('recommendations/generate')
  async generateAiRecommendations(@User() user: IUser, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('ai', 'POST', `/ai/recommendations/generate/${user.user_id}`, body, headers);
  }

  @ResponseMessage('Lấy danh sách gợi ý học tập AI thành công')
  @Get('recommendations/my')
  async getMyAiRecommendations(@User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('ai', 'GET', `/ai/recommendations/my/${user.user_id}`, undefined, headers);
  }

  @ResponseMessage('Cập nhật trạng thái gợi ý AI thành công')
  @Put('recommendations/:id/action')
  async actionAiRecommendation(@Param('id') id: string, @User() user: IUser, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('ai', 'PUT', `/ai/recommendations/${id}/action/${user.user_id}`, body, headers);
  }

  @ResponseMessage('Dịch thuật văn bản bằng AI thành công')
  @Post('translations/translate')
  async translateAiText(@User() user: IUser, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('ai', 'POST', `/ai/translations/translate/${user.user_id}`, body, headers);
  }

  @ResponseMessage('Lấy lịch sử dịch thuật AI thành công')
  @Get('translations/my')
  async getMyAiTranslations(@User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('ai', 'GET', `/ai/translations/my/${user.user_id}`, undefined, headers);
  }

  @ResponseMessage('Tạo phiên trò chuyện Gia sư AI thành công')
  @Post('chat/sessions')
  async createAiChatSession(@User() user: IUser, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('ai', 'POST', `/ai/chat/sessions/${user.user_id}`, body, headers);
  }

  @ResponseMessage('Lấy danh sách phiên trò chuyện Gia sư AI thành công')
  @Get('chat/sessions/my')
  async getMyAiChatSessions(@User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('ai', 'GET', `/ai/chat/sessions/my/${user.user_id}`, undefined, headers);
  }

  @ResponseMessage('Gửi tin nhắn tới Gia sư AI thành công')
  @Post('chat/sessions/messages')
  async sendAiChatMessage(@User() user: IUser, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('ai', 'POST', `/ai/chat/sessions/messages/${user.user_id}`, body, headers);
  }

  @ResponseMessage('Lấy tin nhắn trong phiên chat Gia sư AI thành công')
  @Get('chat/sessions/:id/messages')
  async getAiSessionMessages(@Param('id') id: string, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('ai', 'GET', `/ai/chat/sessions/${id}/messages/${user.user_id}`, undefined, headers);
  }

  @ResponseMessage('Lấy hồ sơ năng lực AI của tôi thành công')
  @Get('learning-profile/my')
  async getMyAiLearningProfile(@User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('ai', 'GET', `/ai/learning-profile/my/${user.user_id}`, undefined, headers);
  }

  @ResponseMessage('Lấy hạn ngạch AI của tôi thành công')
  @Get('quotas/my')
  async getMyAiQuota(@User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('ai', 'GET', `/ai/quotas/my/${user.user_id}`, undefined, headers);
  }

  @ResponseMessage('Gửi đánh giá phản hồi AI thành công')
  @Post('feedback')
  async submitAiFeedback(@User() user: IUser, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('ai', 'POST', `/ai/feedback/${user.user_id}`, body, headers);
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Lấy danh sách AI Models thành công')
  @Get('models')
  async getAiModels(@Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('ai', 'GET', '/ai/models', undefined, headers);
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Tạo AI Model mới thành công')
  @Post('models')
  async createAiModel(@Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('ai', 'POST', '/ai/models', body, headers);
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Lấy danh sách AI Prompts thành công')
  @Get('prompts')
  async getAiPrompts(@Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('ai', 'GET', '/ai/prompts', undefined, headers);
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Tạo AI Prompt mới thành công')
  @Post('prompts')
  async createAiPrompt(@Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('ai', 'POST', '/ai/prompts', body, headers);
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Lấy cấu hình AI Provider chính thành công')
  @Get('admin/config/provider')
  async getAiProviderConfig(@Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('ai', 'GET', '/ai/admin/config/provider', undefined, headers);
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Cập nhật AI Provider chính thành công')
  @Put('admin/config/provider')
  async updateAiProviderConfig(
    @User() user: IUser,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const payload = {
      ...body,
      admin_id: user?.user_id,
    };
    return this.apiGatewayService.forwardRequest('ai', 'PUT', '/ai/admin/config/provider', payload, headers);
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Lấy cấu hình hạn mức AI gói miễn phí thành công')
  @Get('admin/config/free-limits')
  async getAiFreeTierLimits(@Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('ai', 'GET', '/ai/admin/config/free-limits', undefined, headers);
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Cập nhật cấu hình hạn mức AI gói miễn phí thành công')
  @Put('admin/config/free-limits')
  async updateAiFreeTierLimits(
    @User() user: IUser,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const payload = {
      ...body,
      admin_id: user?.user_id,
    };
    return this.apiGatewayService.forwardRequest('ai', 'PUT', '/ai/admin/config/free-limits', payload, headers);
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Lấy thông tin hạn mức AI học viên thành công')
  @Get('admin/users/:userId/quota')
  async getAdminUserQuota(
    @Param('userId') userId: string,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest('ai', 'GET', `/ai/admin/users/${userId}/quota`, undefined, headers);
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Cập nhật hạn mức AI học viên thành công')
  @Put('admin/users/:userId/quota')
  async updateAdminUserQuota(
    @Param('userId') userId: string,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest('ai', 'PUT', `/ai/admin/users/${userId}/quota`, body, headers);
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Reset hạn mức AI cho học viên thành công')
  @Post('admin/users/:userId/quota/reset')
  async resetUserQuota(
    @Param('userId') userId: string,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest('ai', 'POST', `/ai/admin/users/${userId}/quota/reset`, undefined, headers);
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Reset hạn mức AI cho toàn bộ học viên thành công')
  @Post('admin/quotas/reset-all')
  async resetAllQuotas(@Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('ai', 'POST', '/ai/admin/quotas/reset-all', undefined, headers);
  }
}

