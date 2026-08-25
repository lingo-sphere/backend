import { Body, Controller, Get, Param, Post, Put, Query } from '@nestjs/common';
import { VocabularyServiceService } from '@apps/vocabulary-service/src/vocabulary-service.service';
import { CreateLexicalItemDto, SearchVocabularyDto } from '@apps/vocabulary-service/src/dto/lexical-item.dto';
import { CreateIpaSymbolDto } from '@apps/vocabulary-service/src/dto/ipa-symbol.dto';
import { CreateTopicDto } from '@apps/vocabulary-service/src/dto/topic.dto';
import { CreateGrammarPointDto } from '@apps/vocabulary-service/src/dto/grammar-point.dto';
import { AddFlashcardDto, CreateFlashcardDeckDto } from '@apps/vocabulary-service/src/dto/flashcard-deck.dto';
import { StartReviewSessionDto, SubmitReviewSessionDto } from '@apps/vocabulary-service/src/dto/review-session.dto';
import { UpdateLearningSettingsDto } from '@apps/vocabulary-service/src/dto/learning-settings.dto';
import { ResponseMessage } from '@libs/common/src';

@Controller('vocabulary')
export class VocabularyServiceController {
  constructor(private readonly vocabularyService: VocabularyServiceService) {}

  @Get('hello')
  getHello(): string {
    return this.vocabularyService.getHello();
  }

  // =========================================================================
  // 1. LEXICAL ITEMS & SEARCH
  // =========================================================================

  @ResponseMessage('Tạo từ vựng thành công')
  @Post('lexical-items')
  async createLexicalItem(@Body() dto: CreateLexicalItemDto) {
    return this.vocabularyService.createLexicalItem(dto);
  }

  @ResponseMessage('Tra cứu từ vựng thành công')
  @Get('lexical-items/search')
  async searchVocabulary(@Query() query: SearchVocabularyDto, @Query('userId') userId?: string) {
    return this.vocabularyService.searchVocabulary(query, userId);
  }

  @ResponseMessage('Lấy chi tiết từ vựng thành công')
  @Get('lexical-items/:id')
  async getLexicalItemById(@Param('id') id: string) {
    return this.vocabularyService.getLexicalItemById(id);
  }

  // =========================================================================
  // 2. IPA SYMBOLS
  // =========================================================================

  @ResponseMessage('Tạo ký hiệu IPA thành công')
  @Post('ipa-symbols')
  async createIpaSymbol(@Body() dto: CreateIpaSymbolDto) {
    return this.vocabularyService.createIpaSymbol(dto);
  }

  @ResponseMessage('Lấy danh sách ký hiệu IPA thành công')
  @Get('ipa-symbols')
  async getAllIpaSymbols(@Query('symbol_type') symbolType?: string) {
    return this.vocabularyService.getAllIpaSymbols(symbolType);
  }

  @ResponseMessage('Lấy chi tiết ký hiệu IPA thành công')
  @Get('ipa-symbols/:id')
  async getIpaSymbolById(@Param('id') id: string) {
    return this.vocabularyService.getIpaSymbolById(id);
  }

  // =========================================================================
  // 3. TOPICS
  // =========================================================================

  @ResponseMessage('Tạo chủ đề thành công')
  @Post('topics')
  async createTopic(@Body() dto: CreateTopicDto) {
    return this.vocabularyService.createTopic(dto);
  }

  @ResponseMessage('Lấy danh sách chủ đề thành công')
  @Get('topics')
  async getAllTopics(@Query('cefr_level') cefrLevel?: string) {
    return this.vocabularyService.getAllTopics(cefrLevel);
  }

  @ResponseMessage('Lấy chi tiết chủ đề thành công')
  @Get('topics/:id')
  async getTopicById(@Param('id') id: string) {
    return this.vocabularyService.getTopicById(id);
  }

  // =========================================================================
  // 4. GRAMMAR POINTS
  // =========================================================================

  @ResponseMessage('Tạo điểm ngữ pháp thành công')
  @Post('grammar-points')
  async createGrammarPoint(@Body() dto: CreateGrammarPointDto) {
    return this.vocabularyService.createGrammarPoint(dto);
  }

  @ResponseMessage('Lấy danh sách điểm ngữ pháp thành công')
  @Get('grammar-points')
  async getAllGrammarPoints(
    @Query('category') category?: string,
    @Query('cefr_level') cefrLevel?: string,
    @Query('is_featured') isFeatured?: boolean,
  ) {
    return this.vocabularyService.getAllGrammarPoints(category, cefrLevel, isFeatured);
  }

  @ResponseMessage('Lấy chi tiết điểm ngữ pháp thành công')
  @Get('grammar-points/:id')
  async getGrammarPointById(@Param('id') id: string) {
    return this.vocabularyService.getGrammarPointById(id);
  }

  @ResponseMessage('Lấy điểm ngữ pháp theo slug thành công')
  @Get('grammar-points/slug/:slug')
  async getGrammarPointBySlug(@Param('slug') slug: string) {
    return this.vocabularyService.getGrammarPointBySlug(slug);
  }

  // =========================================================================
  // 5. FLASHCARD DECKS & CARDS
  // =========================================================================

  @ResponseMessage('Tạo bộ thẻ Flashcard thành công')
  @Post('flashcards/decks')
  async createFlashcardDeck(@Body() dto: CreateFlashcardDeckDto, @Query('creatorId') creatorId?: string) {
    return this.vocabularyService.createFlashcardDeck(dto, creatorId);
  }

  @ResponseMessage('Lấy danh sách bộ thẻ Flashcard thành công')
  @Get('flashcards/decks')
  async getAllFlashcardDecks(@Query('topic_id') topicId?: string, @Query('cefr_level') cefrLevel?: string) {
    return this.vocabularyService.getAllFlashcardDecks(topicId, cefrLevel);
  }

  @ResponseMessage('Khám phá bộ thẻ Flashcard công khai thành công')
  @Get('flashcards/decks/public/explore')
  async explorePublicDecks(
    @Query('search') search?: string,
    @Query('topic_id') topicId?: string,
    @Query('cefr_level') cefrLevel?: string,
    @Query('sort_by') sortBy?: 'rating' | 'popular' | 'newest',
  ) {
    return this.vocabularyService.explorePublicDecks(search, topicId, cefrLevel, sortBy);
  }

  @ResponseMessage('Lấy chi tiết bộ thẻ Flashcard thành công')
  @Get('flashcards/decks/:id')
  async getFlashcardDeckById(@Param('id') id: string) {
    return this.vocabularyService.getFlashcardDeckById(id);
  }

  @ResponseMessage('Thêm thẻ vào bộ Flashcard thành công')
  @Post('flashcards/decks/:deckId/cards')
  async addCardToDeck(@Param('deckId') deckId: string, @Body() dto: AddFlashcardDto) {
    return this.vocabularyService.addCardToDeck(deckId, dto);
  }

  @ResponseMessage('Đánh giá sao cho bộ thẻ Flashcard thành công')
  @Post('flashcards/decks/:deckId/rate/:userId')
  async rateFlashcardDeck(
    @Param('deckId') deckId: string,
    @Param('userId') userId: string,
    @Body() dto: { rating: number; review?: string },
  ) {
    return this.vocabularyService.rateFlashcardDeck(userId, deckId, dto.rating, dto.review);
  }

  @ResponseMessage('Sao chép bộ thẻ về thư viện cá nhân thành công')
  @Post('flashcards/decks/:deckId/fork/:userId')
  async forkFlashcardDeck(@Param('deckId') deckId: string, @Param('userId') userId: string) {
    return this.vocabularyService.forkFlashcardDeck(userId, deckId);
  }

  @ResponseMessage('Đăng ký học bộ thẻ Flashcard thành công')
  @Post('flashcards/decks/:deckId/enroll/:userId')
  async enrollDeck(@Param('deckId') deckId: string, @Param('userId') userId: string) {
    return this.vocabularyService.enrollDeck(userId, deckId);
  }

  @ResponseMessage('Lấy danh sách bộ thẻ đã đăng ký thành công')
  @Get('flashcards/enrollments/my/:userId')
  async getUserDeckEnrollments(@Param('userId') userId: string) {
    return this.vocabularyService.getUserDeckEnrollments(userId);
  }

  // =========================================================================
  // 6. PROGRESS & REVIEW SESSIONS
  // =========================================================================

  @ResponseMessage('Bắt đầu phiên ôn tập Flashcard thành công')
  @Post('reviews/start/:userId')
  async startReviewSession(@Param('userId') userId: string, @Body() dto: StartReviewSessionDto) {
    return this.vocabularyService.startReviewSession(userId, dto);
  }

  @ResponseMessage('Nộp kết quả phiên ôn tập Flashcard thành công')
  @Post('reviews/:sessionId/submit/:userId')
  async submitReviewSession(
    @Param('sessionId') sessionId: string,
    @Param('userId') userId: string,
    @Body() dto: SubmitReviewSessionDto,
  ) {
    return this.vocabularyService.submitReviewSession(userId, sessionId, dto);
  }

  @ResponseMessage('Lấy tiến độ học từ vựng thành công')
  @Get('progress/my/:userId')
  async getUserVocabProgress(@Param('userId') userId: string, @Query('status') status?: string) {
    return this.vocabularyService.getUserVocabProgress(userId, status);
  }

  // =========================================================================
  // 7. USER LEARNING SETTINGS
  // =========================================================================

  @ResponseMessage('Lấy cài đặt học từ vựng thành công')
  @Get('settings/:userId')
  async getLearningSettings(@Param('userId') userId: string) {
    return this.vocabularyService.getLearningSettings(userId);
  }

  @ResponseMessage('Cập nhật cài đặt học từ vựng thành công')
  @Put('settings/:userId')
  async updateLearningSettings(@Param('userId') userId: string, @Body() dto: UpdateLearningSettingsDto) {
    return this.vocabularyService.updateLearningSettings(userId, dto);
  }
}
