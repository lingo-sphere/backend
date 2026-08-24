import { Body, Controller, Get, Headers, Param, Post, Put, Query } from '@nestjs/common';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import { Public, ResponseMessage, Roles, User, UserRole, IUser } from '@libs/common/src';

@Controller('vocabulary')
export class VocabularyGatewayController {
  constructor(private readonly apiGatewayService: ApiGatewayService) {}

  @Public()
  @ResponseMessage('Test Hello World từ Vocabulary Service qua Gateway')
  @Get('hello')
  async getHelloVocabulary(@Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', '/vocabulary/hello', undefined, headers);
  }

  // =========================================================================
  // 1. LEXICAL ITEMS & SEARCH
  // =========================================================================

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tạo từ vựng thành công')
  @Post('lexical-items')
  async createLexicalItem(@Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'POST', '/vocabulary/lexical-items', body, headers);
  }

  @Public()
  @ResponseMessage('Tra cứu từ vựng thành công')
  @Get('lexical-items/search')
  async searchVocabulary(@Query() query: any, @User() user: IUser, @Headers() headers: any) {
    const userIdQuery = user ? `&userId=${user.user_id}` : '';
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/lexical-items/search?${queryString}${userIdQuery}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy chi tiết từ vựng thành công')
  @Get('lexical-items/:id')
  async getLexicalItemById(@Param('id') id: string, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/lexical-items/${id}`, undefined, headers);
  }

  // =========================================================================
  // 2. IPA SYMBOLS
  // =========================================================================

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Tạo ký hiệu IPA thành công')
  @Post('ipa-symbols')
  async createIpaSymbol(@Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'POST', '/vocabulary/ipa-symbols', body, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách ký hiệu IPA thành công')
  @Get('ipa-symbols')
  async getAllIpaSymbols(@Query() query: any, @Headers() headers: any) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/ipa-symbols${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy chi tiết ký hiệu IPA thành công')
  @Get('ipa-symbols/:id')
  async getIpaSymbolById(@Param('id') id: string, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/ipa-symbols/${id}`, undefined, headers);
  }

  // =========================================================================
  // 3. TOPICS
  // =========================================================================

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Tạo chủ đề thành công')
  @Post('topics')
  async createTopic(@Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'POST', '/vocabulary/topics', body, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách chủ đề thành công')
  @Get('topics')
  async getAllTopics(@Query() query: any, @Headers() headers: any) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/topics${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy chi tiết chủ đề thành công')
  @Get('topics/:id')
  async getTopicById(@Param('id') id: string, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/topics/${id}`, undefined, headers);
  }

  // =========================================================================
  // 4. GRAMMAR POINTS
  // =========================================================================

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tạo chủ điểm ngữ pháp thành công')
  @Post('grammar-points')
  async createGrammarPoint(@Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'POST', '/vocabulary/grammar-points', body, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách chủ điểm ngữ pháp thành công')
  @Get('grammar-points')
  async getAllGrammarPoints(@Query() query: any, @Headers() headers: any) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/grammar-points${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy chi tiết chủ điểm ngữ pháp thành công')
  @Get('grammar-points/:id')
  async getGrammarPointById(@Param('id') id: string, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/grammar-points/${id}`, undefined, headers);
  }

  // =========================================================================
  // 5. FLASHCARD DECKS & CARDS
  // =========================================================================

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tạo bộ thẻ Flashcard thành công')
  @Post('flashcards/decks')
  async createFlashcardDeck(@Body() body: any, @User() user: IUser, @Headers() headers: any) {
    const creatorIdQuery = user ? `?creatorId=${user.user_id}` : '';
    return this.apiGatewayService.forwardRequest('vocabulary', 'POST', `/vocabulary/flashcards/decks${creatorIdQuery}`, body, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách bộ thẻ Flashcard thành công')
  @Get('flashcards/decks')
  async getAllFlashcardDecks(@Query() query: any, @Headers() headers: any) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/flashcards/decks${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy chi tiết bộ thẻ Flashcard thành công')
  @Get('flashcards/decks/:id')
  async getFlashcardDeckById(@Param('id') id: string, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/flashcards/decks/${id}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Thêm thẻ vào bộ Flashcard thành công')
  @Post('flashcards/decks/:deckId/cards')
  async addCardToDeck(@Param('deckId') deckId: string, @Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'POST', `/vocabulary/flashcards/decks/${deckId}/cards`, body, headers);
  }

  @ResponseMessage('Đăng ký học bộ thẻ Flashcard thành công')
  @Post('flashcards/decks/:deckId/enroll')
  async enrollDeck(@Param('deckId') deckId: string, @User() user: IUser, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'POST', `/vocabulary/flashcards/decks/${deckId}/enroll/${user.user_id}`, undefined, headers);
  }

  @ResponseMessage('Lấy danh sách bộ thẻ đã đăng ký thành công')
  @Get('flashcards/enrollments/my')
  async getMyDeckEnrollments(@User() user: IUser, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/flashcards/enrollments/my/${user.user_id}`, undefined, headers);
  }

  // =========================================================================
  // 6. PROGRESS & REVIEW SESSIONS
  // =========================================================================

  @ResponseMessage('Bắt đầu phiên ôn tập Flashcard thành công')
  @Post('reviews/start')
  async startReviewSession(@Body() body: any, @User() user: IUser, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'POST', `/vocabulary/reviews/start/${user.user_id}`, body, headers);
  }

  @ResponseMessage('Nộp kết quả phiên ôn tập Flashcard thành công')
  @Post('reviews/:sessionId/submit')
  async submitReviewSession(
    @Param('sessionId') sessionId: string,
    @Body() body: any,
    @User() user: IUser,
    @Headers() headers: any,
  ) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'POST', `/vocabulary/reviews/${sessionId}/submit/${user.user_id}`, body, headers);
  }

  @ResponseMessage('Lấy tiến độ học từ vựng của tôi thành công')
  @Get('progress/my')
  async getMyVocabProgress(@Query() query: any, @User() user: IUser, @Headers() headers: any) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/progress/my/${user.user_id}${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  // =========================================================================
  // 7. USER LEARNING SETTINGS
  // =========================================================================

  @ResponseMessage('Lấy cài đặt học từ vựng thành công')
  @Get('settings')
  async getMyLearningSettings(@User() user: IUser, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'GET', `/vocabulary/settings/${user.user_id}`, undefined, headers);
  }

  @ResponseMessage('Cập nhật cài đặt học từ vựng thành công')
  @Put('settings')
  async updateMyLearningSettings(@User() user: IUser, @Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('vocabulary', 'PUT', `/vocabulary/settings/${user.user_id}`, body, headers);
  }
}
