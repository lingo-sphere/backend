// Controller API Gateway điều hướng yêu cầu cho dịch vụ luyện tập.
import { assertWritingInput } from '@libs/common/src/utils/writing-input.util';

import { Body, Controller, Delete, Get, Headers, Param, Post, Put, Patch, Query, ForbiddenException, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { IncomingHttpHeaders } from 'http';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import { Public, ResponseMessage, Roles, User, IUser, UserRole, isStaffRole } from '@libs/common/src';

@Controller('practice')
export class PracticeGatewayController {
  constructor(private readonly apiGatewayService: ApiGatewayService) { }

  @Get('daily-limits')
  getDailyLimits(@User() user: IUser, @Headers() headers: IncomingHttpHeaders) { return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/daily-limits/${encodeURIComponent(user.user_id)}`, undefined, headers); }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Get('admin/grammar/tree')
  treeAdminGrammar(@Headers() headers: IncomingHttpHeaders) { return this.apiGatewayService.forwardRequest('practice', 'GET', '/practice/admin/grammar/tree', undefined, headers); }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Get('admin/grammar/:kind')
  listAdminGrammar(@Param('kind') kind: string, @Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) { return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/admin/grammar/${encodeURIComponent(kind)}?${new URLSearchParams(query)}`, undefined, headers); }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Get('admin/grammar/:kind/:id')
  getAdminGrammar(@Param('kind') kind: string, @Param('id') id: string, @Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) { return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/admin/grammar/${encodeURIComponent(kind)}/${encodeURIComponent(id)}?${new URLSearchParams(query)}`, undefined, headers); }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Post('admin/grammar/:kind')
  createAdminGrammar(@Param('kind') kind: string, @Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) { return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/admin/grammar/${encodeURIComponent(kind)}?creatorId=${encodeURIComponent(user.user_id)}`, body, headers); }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Put('admin/grammar/:kind/:id')
  updateAdminGrammar(@Param('kind') kind: string, @Param('id') id: string, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) { return this.apiGatewayService.forwardRequest('practice', 'PUT', `/practice/admin/grammar/${encodeURIComponent(kind)}/${encodeURIComponent(id)}`, body, headers); }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Delete('admin/grammar/:kind/:id')
  deleteAdminGrammar(@Param('kind') kind: string, @Param('id') id: string, @Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) { return this.apiGatewayService.forwardRequest('practice', 'DELETE', `/practice/admin/grammar/${encodeURIComponent(kind)}/${encodeURIComponent(id)}?${new URLSearchParams(query)}`, undefined, headers); }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Post('admin/grammar/:kind/:id/restore')
  restoreAdminGrammar(@Param('kind') kind: string, @Param('id') id: string, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) { return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/admin/grammar/${encodeURIComponent(kind)}/${encodeURIComponent(id)}/restore`, body, headers); }


  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Get('admin/reading')
  listAdminReading(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) { return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/admin/reading?${new URLSearchParams(query)}`, undefined, headers); }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Get('admin/reading/grammar-options')
  grammarOptionsAdminReading(@Headers() headers: IncomingHttpHeaders) { return this.apiGatewayService.forwardRequest('practice', 'GET', '/practice/admin/reading/grammar-options', undefined, headers); }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Get('admin/reading/:id')
  getAdminReading(@Param('id') id: string, @Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) { return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/admin/reading/${encodeURIComponent(id)}?${new URLSearchParams(query)}`, undefined, headers); }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Post('admin/reading')
  createAdminReading(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) { return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/admin/reading?creatorId=${encodeURIComponent(user.user_id)}`, body, headers); }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Put('admin/reading/:id')
  updateAdminReading(@Param('id') id: string, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) { return this.apiGatewayService.forwardRequest('practice', 'PUT', `/practice/admin/reading/${encodeURIComponent(id)}`, body, headers); }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Delete('admin/reading/:id')
  deleteAdminReading(@Param('id') id: string, @Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) { return this.apiGatewayService.forwardRequest('practice', 'DELETE', `/practice/admin/reading/${encodeURIComponent(id)}?${new URLSearchParams(query)}`, undefined, headers); }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Post('admin/reading/:id/restore')
  restoreAdminReading(@Param('id') id: string, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) { return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/admin/reading/${encodeURIComponent(id)}/restore`, body, headers); }


  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Get('admin/writing')
  listAdminWriting(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) { return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/admin/writing?${new URLSearchParams(query)}`, undefined, headers); }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Get('admin/writing/grammar-options')
  grammarOptionsAdminWriting(@Headers() headers: IncomingHttpHeaders) { return this.apiGatewayService.forwardRequest('practice', 'GET', '/practice/admin/writing/grammar-options', undefined, headers); }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Get('admin/writing/:id')
  getAdminWriting(@Param('id') id: string, @Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) { return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/admin/writing/${encodeURIComponent(id)}?${new URLSearchParams(query)}`, undefined, headers); }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Post('admin/writing')
  createAdminWriting(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) { return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/admin/writing?creatorId=${encodeURIComponent(user.user_id)}`, body, headers); }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Put('admin/writing/:id')
  updateAdminWriting(@Param('id') id: string, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) { return this.apiGatewayService.forwardRequest('practice', 'PUT', `/practice/admin/writing/${encodeURIComponent(id)}`, body, headers); }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Delete('admin/writing/:id')
  deleteAdminWriting(@Param('id') id: string, @Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) { return this.apiGatewayService.forwardRequest('practice', 'DELETE', `/practice/admin/writing/${encodeURIComponent(id)}?${new URLSearchParams(query)}`, undefined, headers); }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Post('admin/writing/:id/restore')
  restoreAdminWriting(@Param('id') id: string, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) { return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/admin/writing/${encodeURIComponent(id)}/restore`, body, headers); }


  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Get('admin/speaking')
  listAdminSpeaking(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) { return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/admin/speaking?${new URLSearchParams(query)}`, undefined, headers); }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Post('admin/speaking/tts')
  ttsAdminSpeaking(@Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) { return this.apiGatewayService.forwardRequest('practice', 'POST', '/practice/admin/speaking/tts', body, headers); }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Get('admin/speaking/target-options/:kind')
  speakingTargetOptions(@Param('kind') kind: string, @Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) { return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/admin/speaking/target-options/${encodeURIComponent(kind)}?${new URLSearchParams(query)}`, undefined, headers); }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Get('admin/speaking/:id')
  getAdminSpeaking(@Param('id') id: string, @Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) { return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/admin/speaking/${encodeURIComponent(id)}?${new URLSearchParams(query)}`, undefined, headers); }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Post('admin/speaking')
  createAdminSpeaking(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) { return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/admin/speaking?creatorId=${encodeURIComponent(user.user_id)}`, body, headers); }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Put('admin/speaking/:id')
  updateAdminSpeaking(@Param('id') id: string, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) { return this.apiGatewayService.forwardRequest('practice', 'PUT', `/practice/admin/speaking/${encodeURIComponent(id)}`, body, headers); }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Delete('admin/speaking/:id')
  deleteAdminSpeaking(@Param('id') id: string, @Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) { return this.apiGatewayService.forwardRequest('practice', 'DELETE', `/practice/admin/speaking/${encodeURIComponent(id)}?${new URLSearchParams(query)}`, undefined, headers); }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Post('admin/speaking/:id/restore')
  restoreAdminSpeaking(@Param('id') id: string, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) { return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/admin/speaking/${encodeURIComponent(id)}/restore`, body, headers); }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Get('admin/listening/:type')
  listAdminListening(@Param('type') type: string, @Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/admin/listening/${encodeURIComponent(type)}?${new URLSearchParams(query)}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Get('admin/listening/:type/:id')
  getAdminListening(@Param('type') type: string, @Param('id') id: string, @Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/admin/listening/${encodeURIComponent(type)}/${encodeURIComponent(id)}?${new URLSearchParams(query)}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Post('admin/listening/:type')
  createAdminListening(@Param('type') type: string, @Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/admin/listening/${encodeURIComponent(type)}?creatorId=${encodeURIComponent(user.user_id)}`, body, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Put('admin/listening/:type/:id')
  updateAdminListening(@Param('type') type: string, @Param('id') id: string, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'PUT', `/practice/admin/listening/${encodeURIComponent(type)}/${encodeURIComponent(id)}`, body, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Delete('admin/listening/:type/:id')
  deleteAdminListening(@Param('type') type: string, @Param('id') id: string, @Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'DELETE', `/practice/admin/listening/${encodeURIComponent(type)}/${encodeURIComponent(id)}?${new URLSearchParams(query)}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Post('admin/listening/:type/:id/restore')
  restoreAdminListening(@Param('type') type: string, @Param('id') id: string, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/admin/listening/${encodeURIComponent(type)}/${encodeURIComponent(id)}/restore`, body, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Get('admin/ipa-exercises')
  listAdminIpaExercises(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/admin/ipa-exercises?${new URLSearchParams(query)}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Get('admin/ipa-exercises/:id')
  getAdminIpaExercise(@Param('id') id: string, @Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/admin/ipa-exercises/${id}?${new URLSearchParams(query)}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Post('admin/ipa-exercises')
  createAdminIpaExercise(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/admin/ipa-exercises?creatorId=${encodeURIComponent(user.user_id)}`, body, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Put('admin/ipa-exercises/:id')
  updateAdminIpaExercise(@Param('id') id: string, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'PUT', `/practice/admin/ipa-exercises/${id}`, body, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Delete('admin/ipa-exercises/:id')
  deleteAdminIpaExercise(@Param('id') id: string, @Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'DELETE', `/practice/admin/ipa-exercises/${id}?${new URLSearchParams(query)}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Post('admin/ipa-exercises/:id/restore')
  restoreAdminIpaExercise(@Param('id') id: string, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/admin/ipa-exercises/${id}/restore`, body, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tạo bộ luyện tập thành công')
  @Post('sets')
  async createPracticeSet(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const creatorIdQuery = user ? `?creatorId=${user.user_id}` : '';
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/sets${creatorIdQuery}`, body, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách bộ luyện tập thành công')
  @Get('sets')
  async getAllPracticeSets(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/sets${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy chi tiết bộ luyện tập thành công')
  @Get('sets/:id')
  async getPracticeSetById(@Param('id') id: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/sets/${id}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tạo câu hỏi luyện tập thành công')
  @Post('questions')
  async createPracticeQuestion(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const creatorIdQuery = user ? `?creatorId=${user.user_id}` : '';
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/questions${creatorIdQuery}`, body, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách câu hỏi của bộ luyện tập thành công')
  @Get('sets/:setId/questions')
  async getQuestionsBySetId(@Param('setId') setId: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/sets/${setId}/questions`, undefined, headers);
  }

  @ResponseMessage('Bắt đầu phiên luyện tập thành công')
  @Post('sessions/start')
  async startPracticeSession(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/sessions/start/${user.user_id}`, body, headers);
  }

  @ResponseMessage('Nộp bài phiên luyện tập & chấm điểm thành công')
  @Post('sessions/:sessionId/submit')
  async submitPracticeSession(
    @Param('sessionId') sessionId: string,
    @Body() body: Record<string, unknown>,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/sessions/${sessionId}/submit/${user.user_id}`, body, headers);
  }

  @ResponseMessage('Thêm mục vào lịch ôn tập ngắt quãng SRS thành công')
  @Post('srs/items')
  async createSrsItem(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/srs/items/${user.user_id}`, body, headers);
  }

  @ResponseMessage('Lấy danh sách mục cần ôn tập hôm nay thành công')
  @Get('srs/due')
  async getDueSrsItems(@Query() query: Record<string, string>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/srs/due/${user.user_id}${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @ResponseMessage('Nộp kết quả ôn tập SRS (SM-2) thành công')
  @Post('srs/review')
  async submitSrsReview(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/srs/review/${user.user_id}`, body, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tạo bài nghe luyện tập thành công')
  @Post('listening/exercises')
  async createListeningExercise(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const creatorIdQuery = user ? `?creatorId=${user.user_id}` : '';
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/listening/exercises${creatorIdQuery}`, body, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách bài nghe luyện tập thành công')
  @Get('listening/exercises')
  async getAllListeningExercises(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/listening/exercises${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách practice items cho bài nghe')
  @Get('listening/practice-items')
  async getAllListeningPracticeItems(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/listening/practice-items${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy chi tiết bài nghe luyện tập thành công')
  @Get('listening/exercises/:id')
  async getListeningExerciseById(@Param('id') id: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/listening/exercises/${id}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tạo đoạn câu transcript thành công')
  @Post('listening/segments')
  async createTranscriptSegment(@Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', '/practice/listening/segments', body, headers);
  }

  @ResponseMessage('Nộp bài nghe chép chính tả thành công')
  @Post('listening/dictation/submit')
  async submitListeningDictation(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/listening/dictation/submit/${user.user_id}`, body, headers);
  }

  @ResponseMessage('Tạo phiên luyện nghe thành công')
  @Post('listening/sessions')
  async createListeningSession(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/listening/sessions?userId=${user.user_id}`, body, headers);
  }

  @ResponseMessage('Lấy danh sách phiên luyện nghe thành công')
  @Get('listening/sessions')
  async getListeningSessions(@Query() query: Record<string, string>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const params = new URLSearchParams({ ...query, userId: user.user_id });
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/listening/sessions?${params}`, undefined, headers);
  }

  @ResponseMessage('Lấy phiên luyện nghe thành công')
  @Get('listening/sessions/:sessionId')
  async getListeningSession(@Param('sessionId') sessionId: string, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/listening/sessions/${sessionId}?userId=${user.user_id}`, undefined, headers);
  }

  @ResponseMessage('Nộp câu trả lời nghe thành công')
  @Post('listening/sessions/answer')
  async submitListeningAnswer(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/listening/sessions/answer?userId=${user.user_id}`, body, headers);
  }

  @ResponseMessage('Nộp phiên luyện nghe thành công')
  @Post('listening/sessions/submit')
  async submitListeningSession(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/listening/sessions/submit?userId=${user.user_id}`, body, headers);
  }

  @ResponseMessage('Lấy kết quả phiên luyện nghe thành công')
  @Get('listening/sessions/:sessionId/result')
  async getListeningSessionResult(@Param('sessionId') sessionId: string, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/listening/sessions/${sessionId}/result?userId=${user.user_id}`, undefined, headers);
  }

  @ResponseMessage('Lấy tiến độ cấp độ ngữ pháp cá nhân thành công')
  @Get('grammar/progress/levels')
  getMyGrammarLevels(@User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const params = new URLSearchParams({ userId: user.user_id });
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/grammar/levels?${params}`, undefined, headers);
  }

  @ResponseMessage('Lấy tiến độ chủ đề ngữ pháp cá nhân thành công')
  @Get('grammar/progress/topics')
  getMyGrammarTopics(@Query() query: Record<string, string>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const params = new URLSearchParams({ ...query, userId: user.user_id });
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/grammar/topics?${params}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách cấp độ ngữ pháp thành công')
  @Get('grammar/levels')
  async getGrammarLevels(@User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const effectiveUserId = user?.user_id || '';
    const userIdQuery = effectiveUserId ? `?userId=${effectiveUserId}` : '';
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/grammar/levels${userIdQuery}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách chủ đề ngữ pháp thành công')
  @Get('grammar')
  async getGrammarListAlias(@Query() query: Record<string, string>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.getGrammarTopics(query, user, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách chủ đề ngữ pháp thành công')
  @Get('grammar/topics')
  async getGrammarTopics(@Query() query: Record<string, string>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const effectiveUserId = user?.user_id || '';
    const params = new URLSearchParams(query);
    if (effectiveUserId) {
      params.set('userId', effectiveUserId);
    } else {
      params.delete('userId');
    }
    const queryString = params.toString() ? `?${params.toString()}` : '';
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/grammar/topics${queryString}`, undefined, headers);
  }

  @ResponseMessage('Tạo phiên luyện tập ngữ pháp thành công')
  @Post('grammar/sessions')
  async createGrammarSession(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/grammar/sessions?userId=${user.user_id}`, body, headers);
  }

  @ResponseMessage('Trả lời câu hỏi ngữ pháp thành công')
  @Post('grammar/sessions/answer')
  async submitGrammarAnswer(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/grammar/sessions/answer?userId=${user.user_id}`, body, headers);
  }

  @ResponseMessage('Nộp bài luyện tập ngữ pháp thành công')
  @Post('grammar/sessions/submit')
  async submitGrammarSession(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/grammar/sessions/submit?userId=${user.user_id}`, body, headers);
  }

  @Get('grammar/sessions')
  getGrammarSessions(@Query() query: Record<string, string>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const params = new URLSearchParams({ ...query, userId: user.user_id });
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/grammar/sessions?${params}`, undefined, headers);
  }
  @Get('grammar/sessions/:id')
  getGrammarSession(@Param('id') id: string, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/grammar/sessions/${encodeURIComponent(id)}?userId=${encodeURIComponent(user.user_id)}`, undefined, headers);
  }
  @Put('grammar/sessions/:id')
  saveGrammarDraft(@Param('id') id: string, @Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'PUT', `/practice/grammar/sessions/${encodeURIComponent(id)}?userId=${encodeURIComponent(user.user_id)}`, body, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tạo bài luyện nói thành công')
  @Post('speaking/exercises')
  async createSpeakingExercise(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const creatorIdQuery = user ? `?creatorId=${user.user_id}` : '';
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/speaking/exercises${creatorIdQuery}`, body, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách bài luyện nói thành công')
  @Get('speaking/exercises')
  async getAllSpeakingExercises(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/speaking/exercises${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy chi tiết bài luyện nói thành công')
  @Get('speaking/exercises/:id')
  async getSpeakingExerciseById(@Param('id') id: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/speaking/exercises/${id}`, undefined, headers);
  }

  @ResponseMessage('Nộp bài ghi âm luyện nói & chấm điểm AI thành công')
  @Post('speaking/sessions')
  startSpeakingSession(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', '/practice/speaking/sessions/' + user.user_id, body, headers);
  }

  @Post('speaking/sessions/:sessionId/takes')
  reserveSpeakingTake(@Param('sessionId') sessionId: string, @Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', '/practice/speaking/sessions/' + encodeURIComponent(sessionId) + '/takes/' + user.user_id, body, headers);
  }

  @Post('speaking/attempts/submit')
  async submitSpeakingAttempt(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/speaking/attempts/submit/${user.user_id}`, body, headers);
  }

  @Get('writing/grading/:requestId')
  writingGradingStatus(@Param('requestId') requestId: string, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/writing/grading/${encodeURIComponent(requestId)}/user/${user.user_id}`, undefined, headers);
  }

  @Get('speaking/grading/:requestId')
  speakingGradingStatus(@Param('requestId') requestId: string, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/speaking/grading/${encodeURIComponent(requestId)}/user/${user.user_id}`, undefined, headers);
  }

  @Get('speaking/attempts/:attemptId/vocabulary-source')
  speakingVocabularySource(@Param('attemptId') attemptId: string, @Query() query: Record<string, string>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const params = new URLSearchParams({ word: query.word || '', turn_number: query.turn_number || '0' });
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/speaking/attempts/${encodeURIComponent(attemptId)}/vocabulary-source/${user.user_id}?${params}`, undefined, headers);
  }

  @Post('speaking/attempts/:attemptId/vocabulary')
  saveSpeakingVocabulary(@Param('attemptId') attemptId: string, @Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/speaking/attempts/${encodeURIComponent(attemptId)}/vocabulary/${user.user_id}`, body, headers);
  }

  @Get('writing/submissions/:attemptId/vocabulary-source')
  writingVocabularySource(@Param('attemptId') attemptId: string, @Query() query: Record<string, string>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const params = new URLSearchParams({ word: query.word || '', turn_number: query.turn_number || '0' });
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/writing/submissions/${encodeURIComponent(attemptId)}/vocabulary-source/${user.user_id}?${params}`, undefined, headers);
  }

  @Post('writing/submissions/:attemptId/vocabulary')
  saveWritingVocabulary(@Param('attemptId') attemptId: string, @Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/writing/submissions/${encodeURIComponent(attemptId)}/vocabulary/${user.user_id}`, body, headers);
  }

  @ResponseMessage('Nộp bài ghi âm luyện nói kèm file audio & chấm điểm AI thành công')
  @Post('speaking/attempts/submit-audio')
  @UseInterceptors(FileInterceptor('file'))
  async submitSpeakingAudioAttempt(
    @UploadedFile() file: any,
    @Body() body: Record<string, unknown>,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardUpload(
      'practice',
      `/practice/speaking/attempts/submit-audio/${user.user_id}`,
      file,
      body,
      headers,
    );
  }

  @ResponseMessage('Lấy kết quả phân tích AI chuyên sâu bài nói thành công')
  @Get('speaking/attempts/:attemptId/analysis')
  async getSpeakingAnalysisByAttemptId(
    @Param('attemptId') attemptId: string,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'practice',
      'GET',
      `/practice/speaking/attempts/${attemptId}/analysis`,
      undefined,
      headers,
    );
  }

  @ResponseMessage('Lấy lịch sử bài tập nói của người học thành công')
  @Get('speaking/attempts/my')
  async getMySpeakingAttempts(
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
    @Query() query: Record<string, string>,
  ) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest(
      'practice',
      'GET',
      `/practice/speaking/attempts/my/${user.user_id}${queryString ? `?${queryString}` : ''}`,
      undefined,
      headers,
    );
  }

  @ResponseMessage('Lấy hồ sơ năng lực nói của người học thành công')
  @Get('speaking/profile/my')
  async getMySpeakingProfile(
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'practice',
      'GET',
      `/practice/speaking/profile/${user.user_id}`,
      undefined,
      headers,
    );
  }

  @ResponseMessage('Lấy danh sách bài nói cần ôn tập và kho lỗi sai phát âm thành công')
  @Get('speaking/mistakes/my')
  async getMySpeakingMistakes(
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'practice',
      'GET',
      `/practice/speaking/mistakes/${user.user_id}`,
      undefined,
      headers,
    );
  }

  @ResponseMessage('Lấy hồ sơ năng lực nói của người học theo userId thành công')
  @Get('speaking/profile/:userId')
  async getSpeakingProfileByUserId(
    @Param('userId') userId: string,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    if (user.user_id !== userId && !isStaffRole(user.role)) {
      throw new ForbiddenException('Bạn không có quyền truy cập dữ liệu của người dùng khác');
    }
    return this.apiGatewayService.forwardRequest(
      'practice',
      'GET',
      `/practice/speaking/profile/${userId}`,
      undefined,
      headers,
    );
  }

  @ResponseMessage('Lấy độ thành thạo âm vị thành công')
  @Get('pronunciation/phoneme-mastery/:userId')
  async getPhonemeMastery(
    @Param('userId') userId: string,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const targetUserId =
      user.role === UserRole.ADMIN || user.role === UserRole.INSTRUCTOR
        ? userId
        : user.user_id;
    return this.apiGatewayService.forwardRequest(
      'practice',
      'GET',
      `/practice/pronunciation/phoneme-mastery/${targetUserId}`,
      undefined,
      headers,
    );
  }

  @ResponseMessage('Lấy gợi ý luyện tập phát âm thành công')
  @Get('pronunciation/recommendations/:userId')
  async getPronunciationRecommendations(
    @Param('userId') userId: string,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const targetUserId =
      user.role === UserRole.ADMIN || user.role === UserRole.INSTRUCTOR
        ? userId
        : user.user_id;
    return this.apiGatewayService.forwardRequest(
      'practice',
      'GET',
      `/practice/pronunciation/recommendations/${targetUserId}`,
      undefined,
      headers,
    );
  }

  @ResponseMessage('Lấy dữ liệu phân tích ngữ âm chi tiết thành công')
  @Get('pronunciation/analytics/:userId')
  async getPronunciationAnalytics(
    @Param('userId') userId: string,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
    @Query('period') period?: string,
  ) {
    const targetUserId =
      user.role === UserRole.ADMIN || user.role === UserRole.INSTRUCTOR
        ? userId
        : user.user_id;
    return this.apiGatewayService.forwardRequest(
      'practice',
      'GET',
      `/practice/pronunciation/analytics/${targetUserId}${period ? `?period=${encodeURIComponent(period)}` : ''}`,
      undefined,
      headers,
    );
  }

  @ResponseMessage('Tạo phiên luyện tập phát âm thành công')
  @Get('pronunciation/session/:userId')
  async getPronunciationPracticeSession(
    @Param('userId') userId: string,
    @Query() query: Record<string, string>,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const targetUserId =
      user.role === UserRole.ADMIN || user.role === UserRole.INSTRUCTOR
        ? userId
        : user.user_id;
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest(
      'practice',
      'GET',
      `/practice/pronunciation/session/${targetUserId}${queryString ? '?' + queryString : ''}`,
      undefined,
      headers,
    );
  }

  @ResponseMessage('Nộp kết quả bài luyện phát âm thành công')
  @Post('pronunciation/attempts/:userId')
  async submitPronunciationAttempt(
    @Param('userId') _userId: string,
    @Body() body: Record<string, unknown>,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'practice',
      'POST',
      `/practice/pronunciation/attempts/${user.user_id}`,
      body,
      headers,
    );
  }

  @ResponseMessage('Lấy lịch sử luyện tập phát âm thành công')
  @Get('pronunciation/attempts/:userId')
  async getPronunciationAttemptHistory(
    @Param('userId') userId: string,
    @Query() query: Record<string, string>,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const targetUserId =
      user.role === UserRole.ADMIN || user.role === UserRole.INSTRUCTOR
        ? userId
        : user.user_id;
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest(
      'practice',
      'GET',
      `/practice/pronunciation/attempts/${targetUserId}${queryString ? '?' + queryString : ''}`,
      undefined,
      headers,
    );
  }

  @Public()
  @ResponseMessage('Lấy danh sách bài tập phát âm thành công')
  @Get('pronunciation/exercises')
  async getAllPronunciationExercises(
    @Query() query: Record<string, string>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest(
      'practice',
      'GET',
      `/practice/pronunciation/exercises${queryString ? '?' + queryString : ''}`,
      undefined,
      headers,
    );
  }

  @Public()
  @ResponseMessage('Lấy chi tiết bài tập phát âm thành công')
  @Get('pronunciation/exercises/:id')
  async getPronunciationExerciseById(
    @Param('id') id: string,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'practice',
      'GET',
      `/practice/pronunciation/exercises/${id}`,
      undefined,
      headers,
    );
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tạo bài luyện viết thành công')
  @Post('writing/exercises')
  async createWritingExercise(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const creatorIdQuery = user ? `?creatorId=${user.user_id}` : '';
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/writing/exercises${creatorIdQuery}`, body, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách bài luyện viết thành công')
  @Get('writing/exercises')
  async getAllWritingExercises(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/writing/exercises${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy chi tiết bài luyện viết thành công')
  @Get('writing/exercises/:id')
  async getWritingExerciseById(@Param('id') id: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/writing/exercises/${id}`, undefined, headers);
  }

  @ResponseMessage('Lấy sổ tay Writing thành công')
  @Get('writing/srs')
  async writingSrsList(@User() user: IUser, @Query() query: Record<string,string>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/writing/srs/user/${user.user_id}?${new URLSearchParams(query)}`, undefined, headers);
  }
  @Post('writing/srs/sync')
  async writingSrsSync(@User() user: IUser, @Headers() headers: IncomingHttpHeaders) { return this.apiGatewayService.forwardRequest('practice','POST',`/practice/writing/srs/user/${user.user_id}/sync`,{},headers); }
  @Get('writing/srs/targets/:id')
  async writingSrsDetail(@User() user: IUser, @Param('id') id: string, @Headers() headers: IncomingHttpHeaders) { return this.apiGatewayService.forwardRequest('practice','GET',`/practice/writing/srs/user/${user.user_id}/targets/${id}`,undefined,headers); }
  @Post('writing/srs/targets/:id/start')
  async writingSrsStart(@User() user: IUser, @Param('id') id: string, @Body() body: Record<string,unknown>, @Headers() headers: IncomingHttpHeaders) { return this.apiGatewayService.forwardRequest('practice','POST',`/practice/writing/srs/user/${user.user_id}/targets/${id}/start`,body,headers); }
  @Patch('writing/srs/targets/:id/pause')
  async writingSrsPause(@User() user: IUser, @Param('id') id: string, @Body() body: Record<string,unknown>, @Headers() headers: IncomingHttpHeaders) { return this.apiGatewayService.forwardRequest('practice','PATCH',`/practice/writing/srs/user/${user.user_id}/targets/${id}/pause`,body,headers); }
  @Get('writing/srs/sessions/:id')
  async writingSrsSession(@User() user: IUser, @Param('id') id: string, @Headers() headers: IncomingHttpHeaders) { return this.apiGatewayService.forwardRequest('practice','GET',`/practice/writing/srs/user/${user.user_id}/sessions/${id}`,undefined,headers); }
  @Post('writing/srs/sessions/:id/hint')
  async writingSrsHint(@User() user: IUser, @Param('id') id: string, @Headers() headers: IncomingHttpHeaders) { return this.apiGatewayService.forwardRequest('practice','POST',`/practice/writing/srs/user/${user.user_id}/sessions/${id}/hint`,{},headers); }

  @ResponseMessage('Nộp bài viết & đánh giá AI thành công')
  @Post('writing/submissions/submit')
  async submitWritingSubmission(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    assertWritingInput(body.user_content);
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/writing/submissions/submit/${user.user_id}`, body, headers);
  }

  @ResponseMessage('Lấy danh sách bài nộp writing của người dùng thành công')
  @Get('writing/submissions/my')
  async getMyWritingSubmissions(@Query() query: Record<string, string>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/writing/submissions/my/${user.user_id}${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @ResponseMessage('So sánh phiên bản bài viết thành công')
  @Get('writing/submissions/:id/comparison')
  async getSubmissionComparison(@Param('id') id: string, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const userIdQuery = user ? `?userId=${user.user_id}` : '';
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/writing/submissions/${id}/comparison${userIdQuery}`, undefined, headers);
  }

  @ResponseMessage('Lấy gợi ý bài luyện tập cá nhân hóa thành công')
  @Get('recommendations/:userId')
  async getAdaptivePracticeRecommendations(
    @Param('userId') userId: string,
    @User() user: IUser,
    @Query() query: Record<string, string>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    if (user.user_id !== userId && user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Bạn không có quyền truy cập dữ liệu của người dùng khác');
    }
    const queryString = Object.keys(query).length > 0 ? '?' + new URLSearchParams(query).toString() : '';
    return this.apiGatewayService.forwardRequest(
      'practice',
      'GET',
      `/practice/recommendations/${userId}${queryString}`,
      undefined,
      headers,
    );
  }

  @ResponseMessage('Lấy gợi ý bài viết cá nhân hóa thành công')
  @Get('writing/recommendations/:userId')
  async getWritingRecommendations(
    @Param('userId') userId: string,
    @User() user: IUser,
    @Query() query: Record<string, string>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    if (user.user_id !== userId && user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Bạn không có quyền truy cập dữ liệu của người dùng khác');
    }
    const queryString = Object.keys(query).length > 0 ? '?' + new URLSearchParams(query).toString() : '';
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/writing/recommendations/${userId}${queryString}`, undefined, headers);
  }

  @ResponseMessage('Lấy chi tiết bài nộp writing thành công')
  @Get('writing/submissions/:id')
  async getWritingSubmissionById(@Param('id') id: string, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const userIdQuery = user ? `?userId=${user.user_id}` : '';
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/writing/submissions/${id}${userIdQuery}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy chủ đề gợi ý nhật ký hôm nay thành công')
  @Get('writing/journal/daily-prompt')
  async getDailyJournalPrompt(@Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'GET', '/practice/writing/journal/daily-prompt', undefined, headers);
  }

  @ResponseMessage('Nộp bài viết nhật ký & chấm điểm AI thành công')
  @Post('writing/journal/submit')
  async submitDailyJournal(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/writing/journal/submit/${user.user_id}`, body, headers);
  }

  @ResponseMessage('Lấy lịch sử nhật ký tiếng Anh thành công')
  @Get('writing/journal/history')
  async getDailyJournalHistory(@Query() query: Record<string, string>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/writing/journal/history/${user.user_id}${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @ResponseMessage('Lấy hồ sơ năng lực luyện tập thành công')
  @Get('profile/my')
  async getUserPracticeProfile(@User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/profile/my/${user.user_id}`, undefined, headers);
  }

  @ResponseMessage('Ghi nhận danh sách câu sai thành công')
  @Post('mistakes/record-batch')
  async recordBatchMistakes(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/mistakes/record-batch/${user.user_id}`, body, headers);
  }

  @ResponseMessage('Ghi nhận câu sai thành công')
  @Post('mistakes/record')
  async recordSingleMistake(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/mistakes/record/${user.user_id}`, body, headers);
  }

  @ResponseMessage('Lấy danh sách câu sai thành công')
  @Get('mistakes/my')
  async getMyMistakes(@Query() query: Record<string, string>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/mistakes/my/${user.user_id}${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @ResponseMessage('Lấy danh sách câu sai cần ôn tập hôm nay thành công')
  @Get('mistakes/srs-due')
  async getDueMistakes(@User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/mistakes/srs-due/${user.user_id}`, undefined, headers);
  }

  @ResponseMessage('Ôn tập câu sai thành công')
  @Post('mistakes/:mistakeId/review')
  async reviewMistake(
    @Param('mistakeId') mistakeId: string,
    @Body() body: Record<string, unknown>,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/mistakes/${mistakeId}/review/${user.user_id}`, body, headers);
  }

  @ResponseMessage('Lấy danh sách câu hỏi luyện đề theo chủ đề thành công')
  @Get('topic-drill')
  async getTopicDrillQuestions(@Query() query: Record<string, string>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/topic-drill/${user.user_id}${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @ResponseMessage('Xóa câu hỏi khỏi sổ tay thành công')
  @Delete('mistakes/:mistakeId')
  async deleteMistake(
    @Param('mistakeId') mistakeId: string,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest('practice', 'DELETE', `/practice/mistakes/${user.user_id}/${mistakeId}`, undefined, headers);
  }


  @Public()
  @ResponseMessage('Lấy danh sách context thành công')
  @Get('contexts')
  async getContexts(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/contexts${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Tìm kiếm context thành công')
  @Get('contexts/search')
  async searchContexts(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/contexts/search${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy thống kê context listening thành công')
  @Get('contexts/listening-stats')
  async getListeningContextStats(@Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'GET', '/practice/contexts/listening-stats', undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy chi tiết context thành công')
  @Get('contexts/:id')
  async getContextById(@Param('id') id: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/contexts/${id}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tạo context mới thành công')
  @Post('contexts')
  async createContext(@Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', '/practice/contexts', body, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Cập nhật thứ tự context thành công')
  @Put('contexts/reorder')
  async reorderContexts(@Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'PUT', '/practice/contexts/reorder', body, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Cập nhật context thành công')
  @Put('contexts/:id')
  async updateContext(@Param('id') id: string, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'PUT', `/practice/contexts/${id}`, body, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Xóa context thành công')
  @Delete('contexts/:id')
  async deleteContext(@Param('id') id: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'DELETE', `/practice/contexts/${id}`, undefined, headers);
  }


  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tạo bài đọc thành công')
  @Post('reading/passages')
  async createReadingPassage(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const creatorIdQuery = user ? `?creatorId=${user.user_id}` : '';
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/reading/passages${creatorIdQuery}`, body, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách bài đọc thành công')
  @Get('reading/passages')
  async getAllReadingPassages(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/reading/passages${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy chi tiết bài đọc thành công')
  @Get('reading/passages/:id')
  async getReadingPassageById(@Param('id') id: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/reading/passages/${id}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tạo câu hỏi đọc thành công')
  @Post('reading/questions')
  async createReadingQuestion(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const creatorIdQuery = user ? `?creatorId=${user.user_id}` : '';
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/reading/questions${creatorIdQuery}`, body, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách câu hỏi của bài đọc thành công')
  @Get('reading/passages/:passageId/questions')
  async getQuestionsByPassage(@Param('passageId') passageId: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/reading/passages/${passageId}/questions`, undefined, headers);
  }

  @ResponseMessage('Nộp bài làm đọc hiểu thành công')
  @Post('reading/sessions')
  startReadingSession(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) { return this.apiGatewayService.forwardRequest('practice', 'POST', '/practice/reading/sessions/' + user.user_id, body, headers); }
  @Get('reading/sessions')
  activeReadingSessions(@User() user: IUser, @Headers() headers: IncomingHttpHeaders) { return this.apiGatewayService.forwardRequest('practice', 'GET', '/practice/reading/sessions/active/' + user.user_id, undefined, headers); }
  @Get('reading/sessions/:id')
  getReadingSession(@Param('id') id: string, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) { return this.apiGatewayService.forwardRequest('practice', 'GET', '/practice/reading/sessions/' + encodeURIComponent(id) + '/' + user.user_id, undefined, headers); }
  @Put('reading/sessions/:id')
  saveReadingDraft(@Param('id') id: string, @Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) { return this.apiGatewayService.forwardRequest('practice', 'PUT', '/practice/reading/sessions/' + encodeURIComponent(id) + '/' + user.user_id, body, headers); }
  @Get('reading/attempts/:id')
  reviewReadingAttempt(@Param('id') id: string, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) { return this.apiGatewayService.forwardRequest('practice', 'GET', '/practice/reading/attempt-review/' + encodeURIComponent(id) + '/' + user.user_id, undefined, headers); }
  @Post('reading/ai-explanation/:id/retry')
  retryReadingExplanation(@Param('id') id: string, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) { return this.apiGatewayService.forwardRequest('practice', 'POST', '/practice/reading/ai-explanation/' + encodeURIComponent(id) + '/retry/' + user.user_id, {}, headers); }

  @Post('reading/attempts')
  async submitReadingAttempt(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/reading/attempts/${user.user_id}`, body, headers);
  }

  @ResponseMessage('Lấy lịch sử làm bài đọc thành công')
  @Get('reading/attempts')
  async getReadingAttemptHistory(@Query() query: Record<string, string>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/reading/attempts/${user.user_id}${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @ResponseMessage('Lấy giải thích AI cho bài đọc thành công')
  @Get('reading/ai-explanation/:attemptId')
  async getReadingAIExplanation(
    @Param('attemptId') attemptId: string,
    @Query('userId') queryUserId: string,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const effectiveUserId = user.user_id;
    const userIdQuery = effectiveUserId ? `?userId=${effectiveUserId}` : '';
    return this.apiGatewayService.forwardRequest(
      'practice',
      'GET',
      `/practice/reading/ai-explanation/${attemptId}${userIdQuery}`,
      undefined,
      headers,
    );
  }

  @ResponseMessage('Lấy lịch sử giải thích AI cho bài đọc thành công')
  @Get('reading/ai-explanations')
  async getMyReadingAIExplanations(
    @Query() query: Record<string, string>,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest(
      'practice',
      'GET',
      `/practice/reading/ai-explanations/${user?.user_id}${queryString ? '?' + queryString : ''}`,
      undefined,
      headers,
    );
  }

  @ResponseMessage('Lấy dashboard practice thành công')
  @Get('dashboard/:userId')
  async getDashboard(
    @Param('userId') userId: string,
    @User() user: IUser,
    @Query() query: Record<string, string>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    if (user.user_id !== userId && user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Bạn không có quyền truy cập dữ liệu của người dùng khác');
    }
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest(
      'practice',
      'GET',
      `/practice/dashboard/${userId}${queryString ? '?' + queryString : ''}`,
      undefined,
      headers,
    );
  }

  @ResponseMessage('Lấy trạng thái phân tích dashboard thành công')
  @Get('dashboard/:userId/analysis-status')
  async getDashboardAnalysisStatus(
    @Param('userId') userId: string,
    @User() user: IUser,
    @Query() query: Record<string, string>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    if (user.user_id !== userId && user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Bạn không có quyền truy cập dữ liệu của người dùng khác');
    }
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest(
      'practice',
      'GET',
      `/practice/dashboard/${userId}/analysis-status${queryString ? '?' + queryString : ''}`,
      undefined,
      headers,
    );
  }

  @ResponseMessage('Chẩn đoán điểm yếu bằng AI thành công')
  @Post('dashboard/:userId/analyze')
  async analyzeDashboard(
    @Param('userId') userId: string,
    @User() user: IUser,
    @Query() query: Record<string, string>,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    if (user.user_id !== userId && user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Bạn không có quyền truy cập dữ liệu của người dùng khác');
    }
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest(
      'practice',
      'POST',
      `/practice/dashboard/${userId}/analyze${queryString ? '?' + queryString : ''}`,
      body,
      headers,
    );
  }

  @ResponseMessage('Lấy thống kê theo ngày thành công')
  @Get('dashboard/:userId/daily')
  async getDailyStats(
    @Param('userId') userId: string,
    @User() user: IUser,
    @Query() query: Record<string, string>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    if (user.user_id !== userId && user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Bạn không có quyền truy cập dữ liệu của người dùng khác');
    }
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/dashboard/${userId}/daily${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @ResponseMessage('Lấy top điểm yếu dashboard thành công')
  @Get('dashboard/:userId/weaknesses')
  async getTopWeaknesses(
    @Param('userId') userId: string,
    @User() user: IUser,
    @Query() query: Record<string, string>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    if (user.user_id !== userId && user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Bạn không có quyền truy cập dữ liệu của người dùng khác');
    }
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/dashboard/${userId}/weaknesses${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @ResponseMessage('Lấy tóm tắt phân tích kỹ năng thành công')
  @Get('analytics/:userId/summary')
  async getSkillsSummary(
    @Param('userId') userId: string,
    @User() user: IUser,
    @Query() query: Record<string, string>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    if (user.user_id !== userId && user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Bạn không có quyền truy cập dữ liệu của người dùng khác');
    }
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/analytics/${userId}/summary${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @ResponseMessage('Lấy tất cả điểm yếu phân tích thành công')
  @Get('analytics/:userId/weaknesses/all')
  async getAllWeaknesses(
    @Param('userId') userId: string,
    @User() user: IUser,
    @Query() query: Record<string, string>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    if (user.user_id !== userId && user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Bạn không có quyền truy cập dữ liệu của người dùng khác');
    }
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/analytics/${userId}/weaknesses/all${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @ResponseMessage('Lấy insight liên kỹ năng thành công')
  @Get('analytics/:userId/insights')
  async getCrossSkillInsights(
    @Param('userId') userId: string,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    if (user.user_id !== userId && user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Bạn không có quyền truy cập dữ liệu của người dùng khác');
    }
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/analytics/${userId}/insights`, undefined, headers);
  }

  @ResponseMessage('Lấy phân tích điểm yếu kỹ năng thành công')
  @Get('analytics/:userId/skill/:skill/weaknesses')
  async getSkillWeaknesses(
    @Param('userId') userId: string,
    @Param('skill') skill: string,
    @User() user: IUser,
    @Query() query: Record<string, string>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    if (user.user_id !== userId && user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Bạn không có quyền truy cập dữ liệu của người dùng khác');
    }
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/analytics/${userId}/skill/${skill}/weaknesses${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @ResponseMessage('Ước lượng CEFR kỹ năng thành công')
  @Get('analytics/:userId/skill/:skill/cefr')
  async getSkillCEFR(
    @Param('userId') userId: string,
    @Param('skill') skill: string,
    @User() user: IUser,
    @Query() query: Record<string, string>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    if (user.user_id !== userId && user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Bạn không có quyền truy cập dữ liệu của người dùng khác');
    }
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/analytics/${userId}/skill/${skill}/cefr${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @ResponseMessage('Lấy phân tích toàn diện kỹ năng thành công')
  @Get('analytics/:userId/skill/:skill/full')
  async getFullSkillAnalysis(
    @Param('userId') userId: string,
    @Param('skill') skill: string,
    @User() user: IUser,
    @Query() query: Record<string, string>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    if (user.user_id !== userId && user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Bạn không có quyền truy cập dữ liệu của người dùng khác');
    }
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/analytics/${userId}/skill/${skill}/full${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @ResponseMessage('Lấy thống kê kỹ năng thành công')
  @Get('analytics/:userId/skill/:skill')
  async getSkillStats(
    @Param('userId') userId: string,
    @Param('skill') skill: string,
    @User() user: IUser,
    @Query() query: Record<string, string>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    if (user.user_id !== userId && user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Bạn không có quyền truy cập dữ liệu của người dùng khác');
    }
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/analytics/${userId}/skill/${skill}${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @ResponseMessage('Lấy phân tích ngữ pháp theo ngữ cảnh thành công')
  @Get('analytics/:userId/grammar/context-breakdown')
  async getGrammarContextBreakdown(
    @Param('userId') userId: string,
    @User() user: IUser,
    @Query() query: Record<string, string>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    if (user.user_id !== userId && user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Bạn không có quyền truy cập dữ liệu của người dùng khác');
    }
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest(
      'practice',
      'GET',
      `/practice/analytics/${userId}/grammar/context-breakdown${queryString ? '?' + queryString : ''}`,
      undefined,
      headers,
    );
  }

  @ResponseMessage('Lấy danh sách từ vựng cần ôn thành công')
  @Get('vocabulary/analytics/:userId/due')
  async getWordsNeedingReview(
    @Param('userId') userId: string,
    @User() user: IUser,
    @Query() query: Record<string, string>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    if (user.user_id !== userId && user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Bạn không có quyền truy cập dữ liệu của người dùng khác');
    }
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/vocabulary/analytics/${userId}/due${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @ResponseMessage('Lấy phân tích từ vựng thành công')
  @Get('vocabulary/analytics/:userId')
  async getVocabularyAnalytics(
    @Param('userId') userId: string,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    if (user.user_id !== userId && user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Bạn không có quyền truy cập dữ liệu của người dùng khác');
    }
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/vocabulary/analytics/${userId}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tạo bài nghe Part 1 thành công')
  @Post('listening/part1')
  @UseInterceptors(FileInterceptor('image'))
  async createListeningPart1(
    @UploadedFile() file: any,
    @Body() body: Record<string, unknown>,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const creatorIdQuery = user ? `?creatorId=${user.user_id}` : '';
    if (file) {
      return this.apiGatewayService.forwardUpload('practice', `/practice/listening/part1${creatorIdQuery}`, file, body, headers);
    }
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/listening/part1${creatorIdQuery}`, body, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách bài nghe Part 1 thành công')
  @Get('listening/part1')
  async getAllPart1Exercises(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/listening/part1${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy chi tiết bài nghe Part 1 thành công')
  @Get('listening/part1/:id')
  async getPart1ById(@Param('id') id: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/listening/part1/${id}`, undefined, headers);
  }

  @Get('listening/progress')
  async listeningProgress(@User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/listening/progress?userId=${user.user_id}`, undefined, headers);
  }
  @Get('listening/progress/history')
  async listeningHistory(@Query() query: Record<string, string>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const params = new URLSearchParams({
      userId: user.user_id,
      ...(query.page !== undefined ? { page: query.page } : {}),
      ...(query.limit !== undefined ? { limit: query.limit } : {}),
      ...(query.kind ? { kind: query.kind } : {}),
    });
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/listening/progress/history?${params}`, undefined, headers);
  }
  @Post('listening/progress/:kind/:id/playback')
  listeningPlayback(@Param('kind') kind: string, @Param('id') id: string, @Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/listening/progress/${encodeURIComponent(kind)}/${encodeURIComponent(id)}/playback?userId=${user.user_id}`, body, headers);
  }
  @Get('listening/progress/:kind/:id')
  async getListeningProgress(@Param('kind') kind: string, @Param('id') id: string, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/listening/progress/${kind}/${id}?userId=${user.user_id}`, undefined, headers);
  }
  @Put('listening/progress/:kind/:id')
  async saveListeningProgress(@Param('kind') kind: string, @Param('id') id: string, @Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'PUT', `/practice/listening/progress/${kind}/${id}?userId=${user.user_id}`, body, headers);
  }

  @ResponseMessage('Tạo phiên luyện nghe Part 1 thành công')
  @Post('listening/part1/sessions')
  async createPart1Session(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/listening/part1/sessions?userId=${user.user_id}`, body, headers);
  }

  @ResponseMessage('Lấy phiên luyện nghe Part 1 thành công')
  @Get('listening/part1/sessions/:sessionId')
  async getPart1Session(@Param('sessionId') sessionId: string, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/listening/part1/sessions/${sessionId}?userId=${user.user_id}`, undefined, headers);
  }

  @ResponseMessage('Nộp câu trả lời Part 1 thành công')
  @Post('listening/part1/sessions/answer')
  async submitPart1Answer(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/listening/part1/sessions/answer?userId=${user.user_id}`, body, headers);
  }

  @ResponseMessage('Nộp phiên luyện nghe Part 1 thành công')
  @Post('listening/part1/sessions/submit')
  async submitPart1Session(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/listening/part1/sessions/submit?userId=${user.user_id}`, body, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tạo câu hỏi Part 2 thành công')
  @Post('listening/part2/questions')
  async createPart2Question(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const creatorIdQuery = user ? `?creatorId=${user.user_id}` : '';
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/listening/part2/questions${creatorIdQuery}`, body, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách câu hỏi Part 2 thành công')
  @Get('listening/part2/questions')
  async getAllPart2Questions(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/listening/part2/questions${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy chi tiết câu hỏi Part 2 thành công')
  @Get('listening/part2/questions/:id')
  async getPart2QuestionById(@Param('id') id: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/listening/part2/questions/${id}`, undefined, headers);
  }

  @ResponseMessage('Tạo phiên luyện nghe Part 2 thành công')
  @Post('listening/part2/sessions')
  async createPart2Session(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/listening/part2/sessions?userId=${user.user_id}`, body, headers);
  }

  @ResponseMessage('Lấy phiên luyện nghe Part 2 thành công')
  @Get('listening/part2/sessions/:sessionId')
  async getPart2Session(@Param('sessionId') sessionId: string, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/listening/part2/sessions/${sessionId}?userId=${user.user_id}`, undefined, headers);
  }

  @ResponseMessage('Nộp câu trả lời Part 2 thành công')
  @Post('listening/part2/sessions/answer')
  async submitPart2Answer(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/listening/part2/sessions/answer?userId=${user.user_id}`, body, headers);
  }

  @ResponseMessage('Nộp phiên luyện nghe Part 2 thành công')
  @Post('listening/part2/sessions/submit')
  async submitPart2Session(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/listening/part2/sessions/submit?userId=${user.user_id}`, body, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tạo đoạn hội thoại Part 3 thành công')
  @Post('listening/part3/conversations')
  async createPart3Conversation(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const creatorIdQuery = user ? `?creatorId=${user.user_id}` : '';
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/listening/part3/conversations${creatorIdQuery}`, body, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách hội thoại Part 3 thành công')
  @Get('listening/part3/conversations')
  async getAllPart3Conversations(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/listening/part3/conversations${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy chi tiết hội thoại Part 3 thành công')
  @Get('listening/part3/conversations/:id')
  async getPart3ConversationById(@Param('id') id: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/listening/part3/conversations/${id}`, undefined, headers);
  }

  @ResponseMessage('Tạo phiên luyện nghe Part 3 thành công')
  @Post('listening/part3/sessions')
  async createPart3Session(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/listening/part3/sessions?userId=${user.user_id}`, body, headers);
  }

  @ResponseMessage('Lấy phiên luyện nghe Part 3 thành công')
  @Get('listening/part3/sessions/:sessionId')
  async getPart3Session(@Param('sessionId') sessionId: string, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/listening/part3/sessions/${sessionId}?userId=${user.user_id}`, undefined, headers);
  }

  @ResponseMessage('Nộp câu trả lời Part 3 thành công')
  @Post('listening/part3/sessions/answer')
  async submitPart3Answer(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/listening/part3/sessions/answer?userId=${user.user_id}`, body, headers);
  }

  @ResponseMessage('Phát lại audio Part 3 thành công')
  @Post('listening/part3/sessions/replay')
  async replayPart3Conversation(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/listening/part3/sessions/replay?userId=${user.user_id}`, body, headers);
  }

  @ResponseMessage('Nộp phiên luyện nghe Part 3 thành công')
  @Post('listening/part3/sessions/submit')
  async submitPart3Session(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/listening/part3/sessions/submit?userId=${user.user_id}`, body, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tạo bài nói Part 4 thành công')
  @Post('listening/part4/talks')
  async createPart4Talk(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const creatorIdQuery = user ? `?creatorId=${user.user_id}` : '';
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/listening/part4/talks${creatorIdQuery}`, body, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách bài nói Part 4 thành công')
  @Get('listening/part4/talks')
  async getAllPart4Talks(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/listening/part4/talks${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy chi tiết bài nói Part 4 thành công')
  @Get('listening/part4/talks/:id')
  async getPart4TalkById(@Param('id') id: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/listening/part4/talks/${id}`, undefined, headers);
  }

  @ResponseMessage('Tạo phiên luyện nghe Part 4 thành công')
  @Post('listening/part4/sessions')
  async createPart4Session(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/listening/part4/sessions?userId=${user.user_id}`, body, headers);
  }

  @ResponseMessage('Lấy phiên luyện nghe Part 4 thành công')
  @Get('listening/part4/sessions/:sessionId')
  async getPart4Session(@Param('sessionId') sessionId: string, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/listening/part4/sessions/${sessionId}?userId=${user.user_id}`, undefined, headers);
  }

  @ResponseMessage('Nộp câu trả lời Part 4 thành công')
  @Post('listening/part4/sessions/answer')
  async submitPart4Answer(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/listening/part4/sessions/answer?userId=${user.user_id}`, body, headers);
  }

  @ResponseMessage('Phát lại audio Part 4 thành công')
  @Post('listening/part4/sessions/replay')
  async replayPart4Talk(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/listening/part4/sessions/replay?userId=${user.user_id}`, body, headers);
  }

  @ResponseMessage('Nộp phiên luyện nghe Part 4 thành công')
  @Post('listening/part4/sessions/submit')
  async submitPart4Session(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/listening/part4/sessions/submit?userId=${user.user_id}`, body, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tạo bài dictation thành công')
  @Post('dictation/exercises')
  async createDictation(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const creatorIdQuery = user ? `?creatorId=${user.user_id}` : '';
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/dictation/exercises${creatorIdQuery}`, body, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Phân tích audio cho dictation thành công')
  @Post('dictation/parse-audio')
  async parseAudioDictation(@Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', '/practice/dictation/parse-audio', body, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách bài dictation thành công')
  @Get('dictation/exercises')
  async getAllDictations(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/dictation/exercises${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy chi tiết bài dictation thành công')
  @Get('dictation/exercises/:id')
  async getDictationById(@Param('id') id: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/dictation/exercises/${id}`, undefined, headers);
  }

  @ResponseMessage('Tạo phiên luyện tập dictation thành công')
  @Post('dictation/sessions')
  async createDictationSession(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/dictation/sessions?userId=${user.user_id}`, body, headers);
  }

  @ResponseMessage('Lấy phiên luyện tập dictation thành công')
  @Get('dictation/sessions/:sessionId')
  async getDictationSession(@Param('sessionId') sessionId: string, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/dictation/sessions/${sessionId}?userId=${user.user_id}`, undefined, headers);
  }

  @ResponseMessage('Kiểm tra ô dictation thành công')
  @Post('dictation/sessions/:attemptId/blank-check')
  async checkDictationBlank(@Param('attemptId') attemptId: string, @Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/dictation/sessions/${attemptId}/blank-check?userId=${user.user_id}`, body, headers);
  }

  @ResponseMessage('Nộp kết quả đoạn dictation thành công')
  @Post('dictation/sessions/:attemptId/segment')
  async submitDictationSegment(
    @Param('attemptId') attemptId: string,
    @Body() body: Record<string, unknown>,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/dictation/sessions/${attemptId}/segment?userId=${user.user_id}`, body, headers);
  }

  @ResponseMessage('Phát lại đoạn dictation thành công')
  @Post('dictation/sessions/:attemptId/replay')
  async replayDictationSegment(
    @Param('attemptId') attemptId: string,
    @Body() body: Record<string, unknown>,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/dictation/sessions/${attemptId}/replay?userId=${user.user_id}`, body, headers);
  }

  @ResponseMessage('Sử dụng gợi ý dictation thành công')
  @Post('dictation/sessions/:attemptId/hint')
  async useDictationHint(
    @Param('attemptId') attemptId: string,
    @Body() body: Record<string, unknown>,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/dictation/sessions/${attemptId}/hint?userId=${user.user_id}`, body, headers);
  }

  @ResponseMessage('Nộp bài dictation thành công')
  @Post('dictation/sessions/:attemptId/submit')
  async submitDictation(
    @Param('attemptId') attemptId: string,
    @Body() body: Record<string, unknown>,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/dictation/sessions/${attemptId}/submit?userId=${user.user_id}`, body, headers);
  }
}
