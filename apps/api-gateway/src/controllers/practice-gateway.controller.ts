/**
 * @file practice-gateway.controller.ts
 * @description Controller tiếp nhận và xử lý các tuyến API HTTP cho dịch vụ practice-gateway
 */

import { Body, Controller, Delete, Get, Headers, Param, Post, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { IncomingHttpHeaders } from 'http';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import { Public, ResponseMessage, Roles, User, IUser, UserRole } from '@libs/common/src';

@Controller('practice')
export class PracticeGatewayController {
  constructor(private readonly apiGatewayService: ApiGatewayService) {}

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

  // ============================================================================
  // LISTENING SESSION (Part 1 với 6 câu)
  // ============================================================================
  @Public()
  @ResponseMessage('Tạo phiên luyện nghe thành công')
  @Post('listening/sessions')
  async createListeningSession(@Body() body: Record<string, unknown>, @Query('userId') queryUserId: string, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const effectiveUserId = user?.user_id || (body?.user_id as string) || (body?.userId as string) || queryUserId || '';
    const userIdQuery = effectiveUserId ? `?userId=${effectiveUserId}` : '';
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/listening/sessions${userIdQuery}`, body, headers);
  }

  @Public()
  @ResponseMessage('Lấy phiên luyện nghe thành công')
  @Get('listening/sessions/:sessionId')
  async getListeningSession(@Param('sessionId') sessionId: string, @Query('userId') queryUserId: string, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const effectiveUserId = user?.user_id || queryUserId || '';
    const userIdQuery = effectiveUserId ? `?userId=${effectiveUserId}` : '';
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/listening/sessions/${sessionId}${userIdQuery}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Nộp câu trả lời nghe thành công')
  @Post('listening/sessions/answer')
  async submitListeningAnswer(@Body() body: Record<string, unknown>, @Query('userId') queryUserId: string, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const effectiveUserId = user?.user_id || (body?.user_id as string) || (body?.userId as string) || queryUserId || '';
    const userIdQuery = effectiveUserId ? `?userId=${effectiveUserId}` : '';
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/listening/sessions/answer${userIdQuery}`, body, headers);
  }

  @Public()
  @ResponseMessage('Nộp phiên luyện nghe thành công')
  @Post('listening/sessions/submit')
  async submitListeningSession(@Body() body: Record<string, unknown>, @Query('userId') queryUserId: string, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const effectiveUserId = user?.user_id || (body?.user_id as string) || (body?.userId as string) || queryUserId || '';
    const userIdQuery = effectiveUserId ? `?userId=${effectiveUserId}` : '';
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/listening/sessions/submit${userIdQuery}`, body, headers);
  }

  @Public()
  @ResponseMessage('Lấy kết quả phiên luyện nghe thành công')
  @Get('listening/sessions/:sessionId/result')
  async getListeningSessionResult(@Param('sessionId') sessionId: string, @Query('userId') queryUserId: string, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const effectiveUserId = user?.user_id || queryUserId || '';
    const userIdQuery = effectiveUserId ? `?userId=${effectiveUserId}` : '';
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/listening/sessions/${sessionId}/result${userIdQuery}`, undefined, headers);
  }

  // ============================================================================
  // GRAMMAR PRACTICE
  // ============================================================================
  @Public()
  @ResponseMessage('Lấy danh sách cấp độ ngữ pháp thành công')
  @Get('grammar/levels')
  async getGrammarLevels(@Query('userId') queryUserId: string, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const effectiveUserId = user?.user_id || queryUserId || '';
    const userIdQuery = effectiveUserId ? `?userId=${effectiveUserId}` : '';
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/grammar/levels${userIdQuery}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách chủ đề ngữ pháp thành công')
  @Get('grammar/topics')
  async getGrammarTopics(@Query() query: Record<string, string>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const effectiveUserId = user?.user_id || query.userId || '';
    const params = new URLSearchParams(query);
    if (effectiveUserId) params.set('userId', effectiveUserId);
    const queryString = params.toString() ? `?${params.toString()}` : '';
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/grammar/topics${queryString}`, undefined, headers);
  }

  @ResponseMessage('Tạo phiên luyện tập ngữ pháp thành công')
  @Post('grammar/sessions')
  async createGrammarSession(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const effectiveUserId = user?.user_id || (body.userId as string) || (body.user_id as string) || '';
    const userIdQuery = effectiveUserId ? `?userId=${effectiveUserId}` : '';
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/grammar/sessions${userIdQuery}`, body, headers);
  }

  @ResponseMessage('Trả lời câu hỏi ngữ pháp thành công')
  @Post('grammar/sessions/answer')
  async submitGrammarAnswer(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const effectiveUserId = user?.user_id || (body.userId as string) || (body.user_id as string) || '';
    const userIdQuery = effectiveUserId ? `?userId=${effectiveUserId}` : '';
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/grammar/sessions/answer${userIdQuery}`, body, headers);
  }

  @ResponseMessage('Nộp bài luyện tập ngữ pháp thành công')
  @Post('grammar/sessions/submit')
  async submitGrammarSession(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const effectiveUserId = user?.user_id || (body.userId as string) || (body.user_id as string) || '';
    const userIdQuery = effectiveUserId ? `?userId=${effectiveUserId}` : '';
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/grammar/sessions/submit${userIdQuery}`, body, headers);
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
  @Post('speaking/attempts/submit')
  async submitSpeakingAttempt(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/speaking/attempts/submit/${user.user_id}`, body, headers);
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
    @Query('limit') limit?: number,
  ) {
    return this.apiGatewayService.forwardRequest(
      'practice',
      'GET',
      `/practice/speaking/attempts/my/${user.user_id}${limit ? `?limit=${limit}` : ''}`,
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

  @ResponseMessage('Lấy hồ sơ năng lực nói của người học theo userId thành công')
  @Get('speaking/profile/:userId')
  async getSpeakingProfileByUserId(
    @Param('userId') userId: string,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'practice',
      'GET',
      `/practice/speaking/profile/${userId}`,
      undefined,
      headers,
    );
  }

  // ============================================================================
  // PRONUNCIATION / IPA PRACTICE
  // ============================================================================
  @Public()
  @ResponseMessage('Lấy độ thành thạo âm vị thành công')
  @Get('pronunciation/phoneme-mastery/:userId')
  async getPhonemeMastery(
    @Param('userId') userId: string,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'practice',
      'GET',
      `/practice/pronunciation/phoneme-mastery/${userId}`,
      undefined,
      headers,
    );
  }

  @Public()
  @ResponseMessage('Lấy gợi ý luyện tập phát âm thành công')
  @Get('pronunciation/recommendations/:userId')
  async getPronunciationRecommendations(
    @Param('userId') userId: string,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'practice',
      'GET',
      `/practice/pronunciation/recommendations/${userId}`,
      undefined,
      headers,
    );
  }

  @Public()
  @ResponseMessage('Lấy dữ liệu phân tích ngữ âm chi tiết thành công')
  @Get('pronunciation/analytics/:userId')
  async getPronunciationAnalytics(
    @Param('userId') userId: string,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'practice',
      'GET',
      `/practice/pronunciation/analytics/${userId}`,
      undefined,
      headers,
    );
  }

  @Public()
  @ResponseMessage('Tạo phiên luyện tập phát âm thành công')
  @Get('pronunciation/session/:userId')
  async getPronunciationPracticeSession(
    @Param('userId') userId: string,
    @Query() query: Record<string, string>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest(
      'practice',
      'GET',
      `/practice/pronunciation/session/${userId}${queryString ? '?' + queryString : ''}`,
      undefined,
      headers,
    );
  }

  @Public()
  @ResponseMessage('Nộp kết quả bài luyện phát âm thành công')
  @Post('pronunciation/attempts/:userId')
  async submitPronunciationAttempt(
    @Param('userId') userId: string,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'practice',
      'POST',
      `/practice/pronunciation/attempts/${userId}`,
      body,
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

  @ResponseMessage('Nộp bài viết & đánh giá AI thành công')
  @Post('writing/submissions/submit')
  async submitWritingSubmission(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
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

  // ============================================================================
  // WRITING RECOMMENDATIONS - MUST be before /writing/submissions/:id
  // ============================================================================
  @ResponseMessage('Lấy gợi ý bài viết cá nhân hóa thành công')
  @Get('writing/recommendations/:userId')
  async getWritingRecommendations(
    @Param('userId') userId: string,
    @Query() query: Record<string, string>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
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
    const effectiveUserId = user?.user_id || (body.userId as string) || (body.user_id as string) || '';
    return this.apiGatewayService.forwardRequest('practice', 'POST', `/practice/mistakes/record/${effectiveUserId}`, body, headers);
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

  // ============================================================================
  // CONTEXT (Taxonomy)
  // ============================================================================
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

  // ============================================================================
  // READING PRACTICE
  // ============================================================================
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

  @Public()
  @ResponseMessage('Lấy giải thích AI cho bài đọc thành công')
  @Get('reading/ai-explanation/:attemptId')
  async getReadingAIExplanation(
    @Param('attemptId') attemptId: string,
    @Query('userId') queryUserId: string,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const effectiveUserId = user?.user_id || queryUserId || '';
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

  // ============================================================================
  // PRACTICE DASHBOARD & ANALYTICS (FORWARDED TO PRACTICE-SERVICE)
  // ============================================================================

  @ResponseMessage('Lấy dashboard practice thành công')
  @Get('dashboard/:userId')
  async getDashboard(
    @Param('userId') userId: string,
    @Query() query: Record<string, string>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest(
      'practice',
      'GET',
      `/practice/dashboard/${userId}${queryString ? '?' + queryString : ''}`,
      undefined,
      headers,
    );
  }

  @ResponseMessage('Lấy thống kê theo ngày thành công')
  @Get('dashboard/:userId/daily')
  async getDailyStats(
    @Param('userId') userId: string,
    @Query() query: Record<string, string>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/dashboard/${userId}/daily${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @ResponseMessage('Lấy top điểm yếu dashboard thành công')
  @Get('dashboard/:userId/weaknesses')
  async getTopWeaknesses(
    @Param('userId') userId: string,
    @Query() query: Record<string, string>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/dashboard/${userId}/weaknesses${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @ResponseMessage('Lấy tóm tắt phân tích kỹ năng thành công')
  @Get('analytics/:userId/summary')
  async getSkillsSummary(
    @Param('userId') userId: string,
    @Query() query: Record<string, string>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/analytics/${userId}/summary${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @ResponseMessage('Lấy tất cả điểm yếu phân tích thành công')
  @Get('analytics/:userId/weaknesses/all')
  async getAllWeaknesses(
    @Param('userId') userId: string,
    @Query() query: Record<string, string>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/analytics/${userId}/weaknesses/all${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @ResponseMessage('Lấy insight liên kỹ năng thành công')
  @Get('analytics/:userId/insights')
  async getCrossSkillInsights(
    @Param('userId') userId: string,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/analytics/${userId}/insights`, undefined, headers);
  }

  @ResponseMessage('Lấy phân tích điểm yếu kỹ năng thành công')
  @Get('analytics/:userId/skill/:skill/weaknesses')
  async getSkillWeaknesses(
    @Param('userId') userId: string,
    @Param('skill') skill: string,
    @Query() query: Record<string, string>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/analytics/${userId}/skill/${skill}/weaknesses${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @ResponseMessage('Ước lượng CEFR kỹ năng thành công')
  @Get('analytics/:userId/skill/:skill/cefr')
  async getSkillCEFR(
    @Param('userId') userId: string,
    @Param('skill') skill: string,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/analytics/${userId}/skill/${skill}/cefr`, undefined, headers);
  }

  @ResponseMessage('Lấy phân tích toàn diện kỹ năng thành công')
  @Get('analytics/:userId/skill/:skill/full')
  async getFullSkillAnalysis(
    @Param('userId') userId: string,
    @Param('skill') skill: string,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/analytics/${userId}/skill/${skill}/full`, undefined, headers);
  }

  @ResponseMessage('Lấy thống kê kỹ năng thành công')
  @Get('analytics/:userId/skill/:skill')
  async getSkillStats(
    @Param('userId') userId: string,
    @Param('skill') skill: string,
    @Query() query: Record<string, string>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/analytics/${userId}/skill/${skill}${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @ResponseMessage('Lấy danh sách từ vựng cần ôn thành công')
  @Get('vocabulary/analytics/:userId/due')
  async getWordsNeedingReview(
    @Param('userId') userId: string,
    @Query() query: Record<string, string>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/vocabulary/analytics/${userId}/due${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @ResponseMessage('Lấy phân tích từ vựng thành công')
  @Get('vocabulary/analytics/:userId')
  async getVocabularyAnalytics(
    @Param('userId') userId: string,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest('practice', 'GET', `/practice/vocabulary/analytics/${userId}`, undefined, headers);
  }
}
