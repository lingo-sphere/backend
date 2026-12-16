// Controller tiếp nhận và chuyển tiếp các tuyến API cho dịch vụ từ vựng.

import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { IncomingHttpHeaders } from 'http';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import { Public, ResponseMessage, Roles, User, IUser, UserRole } from '@libs/common/src';

@Controller('vocabulary')
export class VocabularyGatewayController {
  constructor(private readonly apiGatewayService: ApiGatewayService) {}

  @Public()
  @ResponseMessage('Test Hello World từ Vocabulary Service qua Gateway')
  @Get('hello')
  async getHelloVocabulary(@Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', '/vocabulary/hello', undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tạo từ vựng thành công')
  @Post('lexical-items')
  async createLexicalItem(@Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'POST', '/vocabulary/lexical-items', body, headers);
  }

  @ResponseMessage('Đóng góp từ vựng mới thành công')
  @Post('contribute')
  async contributeVocabulary(@Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'POST', '/vocabulary/lexical-items/contribute', body, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Lấy danh sách từ vựng chờ duyệt thành công')
  @Get('contributions')
  async listPendingContributions(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/lexical-items/contributions${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Duyệt từ vựng vào kho chính thức thành công')
  @Post('contributions/:id/approve')
  async approveContribution(@Param('id') id: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'POST', `/vocabulary/lexical-items/${id}/approve`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Đã từ chối đưa vào từ điển chung (giữ riêng trong sổ tay người tạo)')
  @Delete('contributions/:id/reject')
  async rejectContribution(@Param('id') id: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'DELETE', `/vocabulary/lexical-items/${id}/reject`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Nhập hàng loạt từ vựng thành công')
  @Post('bulk-import')
  async bulkImportVocabulary(@Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'POST', '/vocabulary/lexical-items/bulk-import', body, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tạo từ vựng tự động bằng AI thành công')
  @Post('ingest')
  async ingestVocabulary(@Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'POST', '/vocabulary/ingest', body, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tạo nhiều từ vựng tự động thành công')
  @Post('ingest/batch')
  async ingestVocabularyBatch(@Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'POST', '/vocabulary/ingest/batch', body, headers);
  }

  @Public()
  @ResponseMessage('Tra cứu từ vựng thành công')
  @Get('lexical-items/search')
  async searchVocabulary(@Query() query: Record<string, string>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const userIdQuery = user ? `&userId=${user.user_id}` : '';
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/lexical-items/search?${queryString}${userIdQuery}`, undefined, headers);
  }

  @Post('saved/speaking-status')
  speakingSavedStatus(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'POST', `/vocabulary/saved/speaking-status?${new URLSearchParams({ user_id: user.user_id })}`, { source_keys: body.source_keys }, headers);
  }

  @Public()
  @ResponseMessage('Tra cứu nhanh thành công')
  @Get('lookup')
  async lookup(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/lookup${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @ResponseMessage('Lấy lịch sử tìm kiếm thành công')
  @Get('search-history')
  async getSearchHistory(@User() user: IUser, @Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    const params = new URLSearchParams();
    params.append('userId', user.user_id);
    if (query.limit) params.append('limit', String(parseInt(query.limit, 10)));
    if (query.q) params.append('q', query.q);
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/search-history?${params.toString()}`, undefined, headers);
  }

  @ResponseMessage('Lưu lịch sử tìm kiếm thành công')
  @Post('search-history')
  async saveSearchHistory(@User() user: IUser, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'POST', `/vocabulary/search-history?userId=${user.user_id}`, body, headers);
  }

  @ResponseMessage('Xóa lịch sử tìm kiếm thành công')
  @Delete('search-history/:id')
  async deleteSearchHistory(@Param('id') historyId: string, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'DELETE', `/vocabulary/search-history/${historyId}?userId=${user.user_id}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách từ vựng thành công')
  @Get('lexical-items')
  async listLexicalItems(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/lexical-items${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy tất cả từ vựng với cursor-based pagination')
  @Get('lexical-items/all')
  async listAllVocabularies(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/lexical-items/all${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy từ vựng theo view mode (minimal/summary/full)')
  @Get('lexical-items/view/:mode')
  async listVocabulariesByViewMode(
    @Param('mode') mode: string,
    @Query() query: Record<string, string>,
    @Headers() headers: IncomingHttpHeaders
  ) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/lexical-items/view/${mode}${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy chi tiết từ vựng thành công')
  @Get('lexical-items/:id')
  async getLexicalItemById(@Param('id') id: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/lexical-items/${id}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Cập nhật từ vựng thành công')
  @Put('lexical-items/:id')
  async updateLexicalItem(@Param('id') id: string, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'PUT', `/vocabulary/lexical-items/${id}`, body, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Xóa từ vựng thành công')
  @Delete('lexical-items/:id')
  async deleteLexicalItem(@Param('id') id: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'DELETE', `/vocabulary/lexical-items/${id}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Get('admin/ipa-symbols')
  listAdminIpa(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/admin/ipa-symbols?${new URLSearchParams(query)}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Get('admin/ipa-symbols/:id')
  getAdminIpa(@Param('id') id: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/admin/ipa-symbols/${id}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Put('admin/ipa-symbols/:id')
  updateAdminIpa(@Param('id') id: string, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'PUT', `/vocabulary/admin/ipa-symbols/${id}`, body, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách ký hiệu IPA thành công')
  @Get('ipa-symbols')
  async getAllIpaSymbols(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/ipa-symbols${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy chi tiết ký hiệu IPA thành công')
  @Get('ipa-symbols/:id')
  async getIpaSymbolById(@Param('id') id: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/ipa-symbols/${id}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Cập nhật ký hiệu IPA thành công')
  @Put('ipa-symbols/:id')
  async updateIpaSymbol(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders
  ) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'PUT', `/vocabulary/ipa-symbols/${id}`, body, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Upload audio IPA thành công')
  @Post('ipa-symbols/:id/upload-audio')
  async uploadIpaSymbolAudio(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders
  ) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'POST', `/vocabulary/ipa-symbols/${id}/upload-audio`, body, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tạo chủ đề thành công')
  @Post('topics')
  async createTopic(@Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'POST', '/vocabulary/topics', body, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách chủ đề thành công')
  @Get('topics')
  async getAllTopics(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/topics${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy chi tiết chủ đề thành công')
  @Get('topics/:id')
  async getTopicById(@Param('id') id: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/topics/${id}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Cập nhật chủ đề thành công')
  @Put('topics/:id')
  async updateTopic(@Param('id') id: string, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'PUT', `/vocabulary/topics/${id}`, body, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Xóa chủ đề thành công')
  @Delete('topics/:id')
  async deleteTopic(@Param('id') id: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'DELETE', `/vocabulary/topics/${id}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tạo chủ điểm ngữ pháp thành công')
  @Post('grammar-points')
  async createGrammarPoint(@Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'POST', '/vocabulary/grammar-points', body, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách chủ điểm ngữ pháp thành công')
  @Get('grammar-points')
  async getAllGrammarPoints(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/grammar-points${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy chi tiết chủ điểm ngữ pháp thành công')
  @Get('grammar-points/:id')
  async getGrammarPointById(@Param('id') id: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/grammar-points/${id}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách mẹo làm bài TOEIC thành công')
  @Get('toeic-tips')
  async getAllToeicTips(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/toeic-tips${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy chi tiết mẹo làm bài TOEIC thành công')
  @Get('toeic-tips/:id')
  async getToeicTipById(@Param('id') id: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/toeic-tips/${id}`, undefined, headers);
  }

  @ResponseMessage('Tạo bộ thẻ Flashcard thành công')
  @Post('flashcards/decks')
  async createFlashcardDeck(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const creatorIdQuery = `?${new URLSearchParams({ creatorId: user?.user_id || '', role: String(user?.role || '') })}`;
    return this.apiGatewayService.forwardRequest('vocabulary', 'POST', `/vocabulary/flashcards/decks${creatorIdQuery}`, body, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @Get('admin/flashcards/decks')
  async getAdminFlashcardDecks(@User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const query = new URLSearchParams({ userId: user.user_id, role: String(user.role) });
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/admin/flashcards/decks?${query}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách bộ thẻ Flashcard thành công')
  @Get('flashcards/decks')
  async getAllFlashcardDecks(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/flashcards/decks${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Khám phá bộ thẻ Flashcard công khai thành công')
  @Get('flashcards/decks/public/explore')
  async explorePublicDecks(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/flashcards/decks/public/explore${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy hạn mức bộ thẻ gói Miễn phí thành công')
  @Get('flashcards/decks/free-limits')
  async getFreeDeckLimits(@Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', '/vocabulary/flashcards/decks/free-limits', undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy chi tiết bộ thẻ Flashcard thành công')
  @Get('flashcards/decks/:id')
  async getFlashcardDeckById(@Param('id') id: string, @Headers() headers: IncomingHttpHeaders, @User() user: IUser) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/flashcards/decks/${id}?${new URLSearchParams({ userId: user?.user_id || '', role: String(user?.role || '') })}`, undefined, headers);
  }

  @ResponseMessage('Cập nhật bộ thẻ Flashcard thành công')
  @Put('flashcards/decks/:id')
  async updateFlashcardDeck(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders
  ) {
    const userIdQuery = user ? `?${new URLSearchParams({ userId: user.user_id, role: String(user.role || '') })}` : '';
    return this.apiGatewayService.forwardRequest('vocabulary', 'PUT', `/vocabulary/flashcards/decks/${id}${userIdQuery}`, body, headers);
  }

  @Public()
  @ResponseMessage('Lấy số lượng học viên đang lưu bộ thẻ thành công')
  @Get('flashcards/decks/:id/savers-count')
  async getDeckSaversCount(@Param('id') id: string, @Headers() headers: IncomingHttpHeaders, @User() user: IUser) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/flashcards/decks/${id}/savers-count?${new URLSearchParams({ userId: user?.user_id || '', role: String(user?.role || '') })}`, undefined, headers);
  }

  @ResponseMessage('Thêm thẻ vào bộ Flashcard thành công')
  @Post('flashcards/decks/:deckId/cards')
  async addCardToDeck(@Param('deckId') deckId: string, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders, @User() user: IUser) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'POST', `/vocabulary/flashcards/decks/${deckId}/cards?${new URLSearchParams({ userId: user?.user_id || '', role: String(user?.role || '') })}`, body, headers);
  }

  @ResponseMessage('Xóa thẻ khỏi bộ Flashcard thành công')
  @Delete('flashcards/decks/:deckId/cards/:cardId')
  async removeCardFromDeck(
    @Param('deckId') deckId: string,
    @Param('cardId') cardId: string,
    @Headers() headers: IncomingHttpHeaders, @User() user: IUser) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'DELETE', `/vocabulary/flashcards/decks/${deckId}/cards/${cardId}?${new URLSearchParams({ userId: user?.user_id || '', role: String(user?.role || '') })}`, undefined, headers);
  }

  @ResponseMessage('Đánh giá sao cho bộ thẻ Flashcard thành công')
  @Post('flashcards/decks/:deckId/rate')
  async rateFlashcardDeck(@Param('deckId') deckId: string, @User() user: IUser, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'POST', `/vocabulary/flashcards/decks/${deckId}/rate/${user.user_id}?role=${encodeURIComponent(String(user.role || ''))}`, body, headers);
  }

  @ResponseMessage('Sao chép bộ thẻ về thư viện cá nhân thành công')
  @Post('flashcards/decks/:deckId/fork')
  async forkFlashcardDeck(@Param('deckId') deckId: string, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'POST', `/vocabulary/flashcards/decks/${deckId}/fork/${user.user_id}?${new URLSearchParams({ userId: user?.user_id || '', role: String(user?.role || '') })}`, undefined, headers);
  }

  @ResponseMessage('Xóa bộ thẻ Flashcard thành công')
  @Delete('flashcards/decks/:id')
  async deleteFlashcardDeck(@Param('id') id: string, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const userIdQuery = user ? `?${new URLSearchParams({ userId: user.user_id, role: String(user.role || '') })}` : '';
    return this.apiGatewayService.forwardRequest('vocabulary', 'DELETE', `/vocabulary/flashcards/decks/${id}${userIdQuery}`, undefined, headers);
  }

  @ResponseMessage('Đăng ký học bộ thẻ Flashcard thành công')
  @Post('flashcards/decks/:deckId/enroll')
  async enrollDeck(@Param('deckId') deckId: string, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'POST', `/vocabulary/flashcards/decks/${deckId}/enroll/${user.user_id}?${new URLSearchParams({ userId: user?.user_id || '', role: String(user?.role || '') })}`, undefined, headers);
  }

  @ResponseMessage('Hủy lưu bộ thẻ khỏi danh sách của bạn thành công')
  @Delete('flashcards/decks/:deckId/enroll')
  async unenrollDeck(@Param('deckId') deckId: string, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'DELETE', `/vocabulary/flashcards/decks/${deckId}/enroll/${user.user_id}`, undefined, headers);
  }

  @ResponseMessage('Lấy danh sách bộ thẻ đã đăng ký thành công')
  @Get('flashcards/enrollments/my')
  async getMyDeckEnrollments(@User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/flashcards/enrollments/my/${user.user_id}`, undefined, headers);
  }

  @ResponseMessage('Bắt đầu phiên ôn tập Flashcard thành công')
  @Post('reviews/start')
  async startReviewSession(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'POST', `/vocabulary/reviews/start/${user.user_id}`, body, headers);
  }

  @ResponseMessage('Nộp kết quả phiên ôn tập Flashcard thành công')
  @Post('reviews/:sessionId/submit')
  async submitReviewSession(
    @Param('sessionId') sessionId: string,
    @Body() body: Record<string, unknown>,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'POST', `/vocabulary/reviews/${sessionId}/submit/${user.user_id}`, body, headers);
  }


  @Post('flashcards/package/check-decks')
  async checkPackageDecks(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'POST', `/vocabulary/flashcards/package/check-decks/${user.user_id}?role=${encodeURIComponent(String(user.role || ''))}`, body, headers);
  }

  @Post('flashcards/package')
  async packageVocabulary(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'POST', `/vocabulary/flashcards/package/${user.user_id}?role=${encodeURIComponent(String(user.role || ''))}`, body, headers);
  }
  @Get('learning-sessions')
  async listLearningSessions(@User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/learning-sessions/user/${user.user_id}`, undefined, headers);
  }
  @Get('learning-sessions/:sessionId')
  async readLearningSession(@Param('sessionId') id: string, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/learning-sessions/${id}/state/${user.user_id}?role=${encodeURIComponent(String(user.role || ''))}`, undefined, headers);
  }
  @Put('learning-sessions/:sessionId')
  async saveLearningSession(@Param('sessionId') id: string, @Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'PUT', `/vocabulary/learning-sessions/${id}/state/${user.user_id}?role=${encodeURIComponent(String(user.role || ''))}`, body, headers);
  }

  @ResponseMessage('Bắt đầu phiên học thích ứng thành công')
  @Post('learning-sessions')
  async startLearningSession(
    @Body() body: Record<string, unknown>,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'POST', `/vocabulary/learning-sessions/${user.user_id}?${new URLSearchParams({ userId: user?.user_id || '', role: String(user?.role || '') })}`, body, headers);
  }

  @ResponseMessage('Lấy câu hỏi tiếp theo thành công')
  @Get('learning-sessions/:sessionId/next')
  async getNextLearningQuestion(
    @Param('sessionId') sessionId: string,
    @Query('mode') mode: string,
    @Query('vocabId') vocabId: string,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const params = new URLSearchParams({ role: String(user.role || '') });
    if (mode) params.append('mode', mode);
    if (vocabId) params.append('vocabId', vocabId);
    const queryStr = params.toString() ? `?${params.toString()}` : '';
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/learning-sessions/${sessionId}/next/${user.user_id}${queryStr}`, undefined, headers);
  }

  @ResponseMessage('Gửi câu trả lời bài tập thành công')
  @Post('learning-sessions/:sessionId/answers')
  async submitLearningAnswer(
    @Param('sessionId') sessionId: string,
    @Body() body: Record<string, unknown>,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'POST', `/vocabulary/learning-sessions/${sessionId}/answers/${user.user_id}?${new URLSearchParams({ userId: user?.user_id || '', role: String(user?.role || '') })}`, body, headers);
  }

  @ResponseMessage('Hoàn thành phiên học thích ứng thành công')
  @Post('learning-sessions/:sessionId/complete')
  async completeLearningSession(
    @Param('sessionId') sessionId: string,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'POST', `/vocabulary/learning-sessions/${sessionId}/complete/${user.user_id}?${new URLSearchParams({ userId: user?.user_id || '', role: String(user?.role || '') })}`, {}, headers);
  }

  @ResponseMessage('Lấy danh sách từ sai thành công')
  @Get('wrong-words')
  async getWrongWords(
    @Query() query: Record<string, string>,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/wrong-words/${user.user_id}${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @ResponseMessage('Lấy tiến độ học từ vựng của tôi thành công')
  @Get('progress/my')
  async getMyVocabProgress(@Query() query: Record<string, string>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/progress/my/${user.user_id}${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @ResponseMessage('Lấy dữ liệu phân tích Vocabulary Dashboard thành công')
  @Get('dashboard/overview')
  async getVocabularyDashboardOverview(@User() user: IUser, @Headers() headers: IncomingHttpHeaders, @Query('period') period?: string) {
    const query = period ? `?period=${encodeURIComponent(period)}` : '';
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/dashboard/overview/${user.user_id}${query}`, undefined, headers);
  }

  @ResponseMessage('Lấy cài đặt học từ vựng thành công')
  @Get('settings')
  async getMyLearningSettings(@User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/settings/${user.user_id}`, undefined, headers);
  }

  @ResponseMessage('Cập nhật cài đặt học từ vựng thành công')
  @Put('settings')
  async updateMyLearningSettings(@User() user: IUser, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'PUT', `/vocabulary/settings/${user.user_id}`, body, headers);
  }

  @ResponseMessage('Lấy tiến độ học hàng ngày thành công')
  @Get('daily-progress')
  async getMyDailyProgress(@User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/daily-progress/${user.user_id}`, undefined, headers);
  }

  @ResponseMessage('Lưu từ vựng thành công')
  @Post('saved')
  async saveVocabulary(
    @Body() body: { lexical_item_id: string; meaning_index: number },
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    if (!user?.user_id) {
      throw new Error('Unauthorized: Vui lòng đăng nhập để lưu từ vựng');
    }
    return this.apiGatewayService.forwardRequest(
      'vocabulary',
      'POST',
      `/vocabulary/saved?user_id=${user.user_id}`,
      body,
      headers,
    );
  }

  @ResponseMessage('Xóa từ vựng đã lưu thành công')
  @Delete('saved/:lexicalItemId/:meaningIndex')
  async unsaveVocabulary(
    @Param('lexicalItemId') lexicalItemId: string,
    @Param('meaningIndex') meaningIndex: number,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    if (!user?.user_id) {
      throw new Error('Unauthorized: Vui lòng đăng nhập để xóa từ vựng');
    }
    return this.apiGatewayService.forwardRequest(
      'vocabulary',
      'DELETE',
      `/vocabulary/saved/${lexicalItemId}/${meaningIndex}?user_id=${user.user_id}`,
      undefined,
      headers,
    );
  }

  @ResponseMessage('Lấy danh sách từ đã lưu thành công')
  @Get('saved')
  async getSavedVocabulary(
    @Query() query: { page?: string; limit?: string; search?: string },
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    if (!user?.user_id) {
      return { items: [], pagination: { page: 1, limit: 20, total: 0, total_pages: 0 } };
    }
    const params = new URLSearchParams();
    params.append('user_id', user.user_id);
    if (query.search) params.append('search', query.search);
    if (query.page) params.append('page', String(parseInt(query.page, 10)));
    if (query.limit) params.append('limit', String(parseInt(query.limit, 10)));
    return this.apiGatewayService.forwardRequest(
      'vocabulary',
      'GET',
      `/vocabulary/saved?${params.toString()}`,
      undefined,
      headers,
    );
  }

  @ResponseMessage('Kiểm tra trạng thái lưu thành công')
  @Get('saved/check')
  async checkVocabularySaved(
    @Query() query: { lexical_item_id: string; meaning_index: string },
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    if (!user?.user_id) {
      return false;
    }
    const params = new URLSearchParams();
    params.append('user_id', user.user_id);
    params.append('lexical_item_id', query.lexical_item_id);
    params.append('meaning_index', String(parseInt(query.meaning_index, 10)));
    return this.apiGatewayService.forwardRequest(
      'vocabulary',
      'GET',
      `/vocabulary/saved/check?${params.toString()}`,
      undefined,
      headers,
    );
  }

  @ResponseMessage('Lấy danh sách saved meaning indices thành công')
  @Get('saved/indices')
  async getSavedMeaningIndices(
    @Query() query: { lexical_item_id: string },
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    if (!user?.user_id) {
      return [];
    }
    const params = new URLSearchParams();
    params.append('user_id', user.user_id);
    params.append('lexical_item_id', query.lexical_item_id);
    return this.apiGatewayService.forwardRequest(
      'vocabulary',
      'GET',
      `/vocabulary/saved/indices?${params.toString()}`,
      undefined,
      headers,
    );
  }

  @ResponseMessage('Tự động sinh audio TTS và lưu vào từ vựng thành công')
  @Post('audio/auto-generate')
  async autoGenerateVocabularyAudio(
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'vocabulary',
      'POST',
      '/vocabulary/audio/auto-generate',
      body,
      headers,
    );
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Lấy danh sách chủ điểm ngữ pháp quản trị thành công')
  @Get('admin/grammar-points')
  async getAdminGrammarPoints(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/admin/grammar-points${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Lấy chi tiết chủ điểm ngữ pháp quản trị thành công')
  @Get('admin/grammar-points/:id')
  async getAdminGrammarPointById(@Param('id') id: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/admin/grammar-points/${id}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tạo chủ điểm ngữ pháp thành công')
  @Post('admin/grammar-points')
  async createAdminGrammarPoint(@Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'POST', '/vocabulary/admin/grammar-points', body, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Cập nhật chủ điểm ngữ pháp thành công')
  @Put('admin/grammar-points/:id')
  async updateAdminGrammarPoint(@Param('id') id: string, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'PUT', `/vocabulary/admin/grammar-points/${id}`, body, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Cập nhật trạng thái xuất bản thành công')
  @Patch('admin/grammar-points/:id/publish')
  async togglePublishGrammarPoint(@Param('id') id: string, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'PATCH', `/vocabulary/admin/grammar-points/${id}/publish`, body, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Xóa chủ điểm ngữ pháp thành công')
  @Delete('admin/grammar-points/:id')
  async deleteAdminGrammarPoint(@Param('id') id: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'DELETE', `/vocabulary/admin/grammar-points/${id}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tải lên ảnh chủ điểm ngữ pháp thành công')
  @Post('admin/grammar-points/:id/upload-image')
  @UseInterceptors(FileInterceptor('file'))
  async uploadGrammarImage(
    @Param('id') id: string,
    @UploadedFile() file: any,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardUpload('vocabulary', `/vocabulary/admin/grammar-points/${id}/upload-image`, file, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Lấy danh sách mẹo làm bài TOEIC quản trị thành công')
  @Get('admin/toeic-tips')
  async getAdminToeicTips(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/admin/toeic-tips${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Lấy chi tiết mẹo làm bài TOEIC quản trị thành công')
  @Get('admin/toeic-tips/:id')
  async getAdminToeicTipById(@Param('id') id: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/admin/toeic-tips/${id}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tạo mẹo làm bài TOEIC thành công')
  @Post('admin/toeic-tips')
  async createAdminToeicTip(@Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'POST', '/vocabulary/admin/toeic-tips', body, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Cập nhật mẹo làm bài TOEIC thành công')
  @Put('admin/toeic-tips/:id')
  async updateAdminToeicTip(@Param('id') id: string, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'PUT', `/vocabulary/admin/toeic-tips/${id}`, body, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Cập nhật trạng thái xuất bản mẹo TOEIC thành công')
  @Patch('admin/toeic-tips/:id/publish')
  async togglePublishToeicTip(@Param('id') id: string, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'PATCH', `/vocabulary/admin/toeic-tips/${id}/publish`, body, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Xóa mẹo làm bài TOEIC thành công')
  @Delete('admin/toeic-tips/:id')
  async deleteAdminToeicTip(@Param('id') id: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'DELETE', `/vocabulary/admin/toeic-tips/${id}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tải lên ảnh mẹo làm bài TOEIC thành công')
  @Post('admin/toeic-tips/:id/upload-image')
  @UseInterceptors(FileInterceptor('file'))
  async uploadToeicTipImage(
    @Param('id') id: string,
    @UploadedFile() file: any,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardUpload('vocabulary', `/vocabulary/admin/toeic-tips/${id}/upload-image`, file, undefined, headers);
  }
}
