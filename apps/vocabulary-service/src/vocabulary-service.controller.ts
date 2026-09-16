/**
 * @file vocabulary-service.controller.ts
 * @description Controller tiếp nhận và xử lý các tuyến API HTTP cho dịch vụ vocabulary-service
 */

import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  UsePipes,
  ValidationPipe,
  UseInterceptors,
  UploadedFile,
  Logger,
} from '@nestjs/common';
import { UserVocabularyItemService } from '@apps/vocabulary-service/src/services/user-vocabulary-item.service';
import { Public } from '@libs/common/src';
import { FileInterceptor } from '@nestjs/platform-express';
import { VocabularyServiceService } from '@apps/vocabulary-service/src/vocabulary-service.service';
import { DiscoveryClientService } from '@libs/config/src';
import {
  CreateVocabularyDto,
  UpdateVocabularyDto,
  SearchVocabularyDto,
  GetByLevelDto,
  CreateMeaningDto,
  UpdateMeaningDto,
  ReorderMeaningsDto,
  CreateExampleDto,
  UpdateExampleDto,
  LookupQueryDto,
  SaveSearchHistoryDto,
  SearchHistoryQueryDto,
} from '@apps/vocabulary-service/src/dto/vocabulary.dto';
import { UpdateIpaSymbolDto } from '@apps/vocabulary-service/src/dto/ipa-symbol.dto';
import { CreateTopicDto } from '@apps/vocabulary-service/src/dto/topic.dto';

@Controller('vocabulary')
@UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
export class VocabularyServiceController {
  private readonly logger = new Logger(VocabularyServiceController.name);

  constructor(
    private readonly vocabularyService: VocabularyServiceService,
    private readonly discoveryClient: DiscoveryClientService,
    private readonly userVocabularyItemService: UserVocabularyItemService,
  ) { }

  // ==================== LEXICAL ITEMS ====================

  // --- CRUD ---

  @Post('lexical-items')
  async createLexicalItem(@Body() dto: CreateVocabularyDto) {
    return this.vocabularyService.createLexicalItem(dto);
  }

  @Get('lexical-items')
  async listLexicalItems(@Query() query: SearchVocabularyDto) {
    return this.vocabularyService.listLexicalItems(query);
  }

  // Tối ưu: Streaming list all vocabularies (cursor-based)
  @Get('lexical-items/all')
  async listAllVocabularies(
    @Query('l') level?: string,
    @Query('limit') limit?: number,
    @Query('cursor') cursor?: string,
  ) {
    return this.vocabularyService.listAllVocabularies({ l: level, limit, cursor });
  }

  // Tối ưu: List với view mode (minimal, summary, full)
  @Get('lexical-items/view/:mode')
  async listByViewMode(
    @Param('mode') mode: 'minimal' | 'summary',
    @Query() query: any,
  ) {
    return this.vocabularyService.listLexicalItems({ ...query, view: mode });
  }

  @Get('lexical-items/search')
  async searchVocabulary(@Query() query: SearchVocabularyDto, @Query('userId') userId?: string) {
    return this.vocabularyService.searchVocabulary(query, userId);
  }

  // ==================== LOOKUP (Autocomplete) ====================

  /**
   * Lookup endpoint cho autocomplete - nhẹ và nhanh
   * GET /vocabulary/lookup?q=comp
   *
   * Priority: EXACT > PREFIX > FUZZY
   * Chỉ trả tối đa 8 results
   */
  @Public()
  @Get('lookup')
  async lookup(@Query() query: LookupQueryDto) {
    const { q = '', limit = 8 } = query;
    // Validate limit
    const safeLimit = Math.min(Math.max(1, limit), 20);
    return this.vocabularyService.lookup(q, safeLimit);
  }

  // ==================== SEARCH HISTORY ====================

  /**
   * Lấy lịch sử tìm kiếm của user
   * GET /vocabulary/search-history?userId=xxx&limit=10
   */
  @Get('search-history')
  async getSearchHistory(
    @Query('userId') userId: string,
    @Query('limit') limit?: string,
  ) {
    // Parse limit as integer
    const parsedLimit = limit ? parseInt(limit, 10) : 10;
    return this.vocabularyService.getSearchHistory(userId, parsedLimit);
  }

  /**
   * Lưu lịch sử tìm kiếm
   * POST /vocabulary/search-history
   * Body: { vocabularyId, searchQuery, searchType }
   */
  @Post('search-history')
  async saveSearchHistory(
    @Query('userId') userId: string,
    @Body() dto: SaveSearchHistoryDto,
  ) {
    return this.vocabularyService.saveSearchHistory(userId, dto);
  }

  /**
   * Xóa tất cả lịch sử tìm kiếm của user
   * DELETE /vocabulary/search-history/clear?userId=xxx
   */
  @Delete('search-history/clear')
  async clearAllHistory(@Query('userId') userId: string) {
    return this.vocabularyService.clearSearchHistory(userId);
  }

  /**
   * Xóa một lịch sử tìm kiếm
   * DELETE /vocabulary/search-history/:id?userId=xxx
   */
  @Delete('search-history/:id')
  async deleteSearchHistory(
    @Param('id') historyId: string,
    @Query('userId') userId: string,
  ) {
    return this.vocabularyService.deleteSearchHistory(userId, historyId);
  }

  @Get('lexical-items/:id')
  async getLexicalItemById(@Param('id') id: string) {
    return this.vocabularyService.getLexicalItemById(id);
  }

  @Put('lexical-items/:id')
  async updateLexicalItem(@Param('id') id: string, @Body() dto: UpdateVocabularyDto) {
    return this.vocabularyService.updateLexicalItem(id, dto);
  }

  @Delete('lexical-items/:id')
  async deleteLexicalItem(@Param('id') id: string) {
    return this.vocabularyService.deleteLexicalItem(id);
  }

  @Post('lexical-items/:id/upload-audio')
  @UseInterceptors(FileInterceptor('file'))
  async uploadLexicalItemAudio(
    @Param('id') id: string,
    @UploadedFile() file: any,
    @Body('audio_type') audioType: 'us' | 'uk' = 'us',
  ) {
    // Gọi media-service qua discovery
    const mediaService = await this.discoveryClient.resolveService('media-service');

    if (!mediaService) {
      throw new Error('Media service không khả dụng');
    }

    const mediaUrl = `http://${mediaService.host}:${mediaService.port}`;

    // Tạo FormData để forward file lên media-service
    const formData = new FormData();
    // Convert Buffer to Blob
    const blob = new Blob([file.buffer], { type: file.mimetype });
    formData.append('file', blob, file.originalname);
    formData.append('media_owner_type', 'VOCABULARY');

    // Gọi media-service
    const response = await fetch(`${mediaUrl}/media/upload`, {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      throw new Error('Upload audio thất bại');
    }

    const result = await response.json();

    // Update lexical item với audio URL
    const audioField = audioType === 'us' ? 'us' : 'uk';
    await this.vocabularyService.updateLexicalItem(id, { [audioField]: result.storage_key });

    return {
      url: result.public_url,
      storage_key: result.storage_key,
    };
  }

  // ==================== MEANINGS ====================

  @Post('lexical-items/:id/meanings')
  async addMeaningToLexicalItem(@Param('id') id: string, @Body() dto: CreateMeaningDto) {
    return this.vocabularyService.addMeaningToLexicalItem(id, dto);
  }

  @Put('meanings/:id')
  async updateMeaning(@Param('id') id: string, @Body() dto: UpdateMeaningDto) {
    return this.vocabularyService.updateMeaning(id, dto);
  }

  @Get('meanings/:id')
  async getMeaningById(@Param('id') id: string) {
    return this.vocabularyService.getMeaningById(id);
  }

  @Delete('meanings/:id')
  async deleteMeaning(@Param('id') id: string) {
    return this.vocabularyService.deleteMeaning(id);
  }

  @Put('lexical-items/:id/meanings/reorder')
  async reorderMeanings(@Param('id') id: string, @Body() dto: ReorderMeaningsDto) {
    return this.vocabularyService.reorderMeanings(id, dto);
  }

  // ==================== EXAMPLES ====================

  @Post('meanings/:meaningId/examples')
  async addExampleToMeaning(@Param('meaningId') meaningId: string, @Body() dto: CreateExampleDto) {
    return this.vocabularyService.addExampleToMeaning(meaningId, dto);
  }

  @Put('examples/:id')
  async updateExample(@Param('id') id: string, @Body() dto: UpdateExampleDto) {
    return this.vocabularyService.updateExample(id, dto);
  }

  @Delete('examples/:id')
  async deleteExample(@Param('id') id: string) {
    return this.vocabularyService.deleteExample(id);
  }

  // ==================== IPA SYMBOLS ====================

  @Get('ipa-symbols')
  async getAllIpaSymbols(@Query('symbol_type') symbolType?: string) {
    return this.vocabularyService.getAllIpaSymbols(symbolType);
  }

  @Get('ipa-symbols/:id')
  async getIpaSymbolById(@Param('id') id: string) {
    return this.vocabularyService.getIpaSymbolById(id);
  }

  @Put('ipa-symbols/:id')
  async updateIpaSymbol(@Param('id') id: string, @Body() dto: UpdateIpaSymbolDto) {
    return this.vocabularyService.updateIpaSymbol(id, dto);
  }

  @Post('ipa-symbols/:id/upload-audio')
  @UseInterceptors(FileInterceptor('file'))
  async uploadIpaSymbolAudio(
    @Param('id') id: string,
    @UploadedFile() file: any,
    @Body('audio_type') audioType: 'symbol' | 'example' = 'symbol',
  ) {
    // Gọi media-service qua discovery
    const mediaService = await this.discoveryClient.resolveService('media-service');

    if (!mediaService) {
      throw new Error('Media service không khả dụng');
    }

    const mediaUrl = `http://${mediaService.host}:${mediaService.port}`;

    // Tạo FormData để forward file lên media-service
    const formData = new FormData();
    // Convert Buffer to Blob
    const blob = new Blob([file.buffer], { type: file.mimetype });
    formData.append('file', blob, file.originalname);
    formData.append('media_owner_type', 'SYSTEM');
    formData.append('source_context', `ipa-symbol:${id}`);

    // Upload qua media-service
    const uploadResponse = await fetch(`${mediaUrl}/media/upload`, {
      method: 'POST',
      body: formData as any,
    });

    if (!uploadResponse.ok) {
      const errorText = await uploadResponse.text();
      throw new Error(`Upload failed: ${errorText}`);
    }

    const uploadResult = await uploadResponse.json();

    // Update IPA symbol với URL từ media-service
    const fieldToUpdate = audioType === 'symbol' ? 'audio_url' : 'example_audio_url';
    const mediaUrlPath = uploadResult.url || uploadResult.file_url || uploadResult.storage_key;

    await this.vocabularyService.updateIpaSymbol(id, { [fieldToUpdate]: mediaUrlPath } as UpdateIpaSymbolDto);

    this.logger.log(`[IPA Audio] Uploaded via media-service: ${mediaUrlPath}`);

    return {
      success: true,
      url: mediaUrlPath,
      storage_key: uploadResult.storage_key,
    };
  }

  // ==================== TOPICS ====================

  @Post('topics')
  async createTopic(@Body() dto: CreateTopicDto) {
    return this.vocabularyService.createTopic(dto);
  }

  @Get('topics')
  async getAllTopics(@Query('cefr_level') cefrLevel?: string) {
    return this.vocabularyService.getAllTopics(cefrLevel);
  }

  @Get('topics/:id')
  async getTopicById(@Param('id') id: string) {
    return this.vocabularyService.getTopicById(id);
  }

  // ==================== EXISTING ENDPOINTS (giữ nguyên) ====================

  @Post('flashcards/decks')
  async createFlashcardDeck(
    @Body() dto: any,
    @Query('creatorId') creatorId?: string,
  ) {
    return this.vocabularyService.createFlashcardDeck(dto, creatorId);
  }

  @Get('flashcards/decks')
  async getAllFlashcardDecks(
    @Query('topic_id') topicId?: string,
    @Query('cefr_level') cefrLevel?: string,
  ) {
    return this.vocabularyService.getAllFlashcardDecks(topicId, cefrLevel);
  }

  @Get('flashcards/decks/public/explore')
  async explorePublicDecks(
    @Query('search') search?: string,
    @Query('topic_id') topicId?: string,
    @Query('cefr_level') cefrLevel?: string,
    @Query('sort_by') sortBy?: 'rating' | 'popular' | 'newest',
  ) {
    return this.vocabularyService.explorePublicDecks(search, topicId, cefrLevel, sortBy);
  }

  @Get('flashcards/decks/:id')
  async getFlashcardDeckById(@Param('id') id: string) {
    return this.vocabularyService.getFlashcardDeckById(id);
  }

  @Post('flashcards/decks/:deckId/cards')
  async addCardToDeck(@Param('deckId') deckId: string, @Body() dto: any) {
    return this.vocabularyService.addCardToDeck(deckId, dto);
  }

  @Post('flashcards/decks/:deckId/rate/:userId')
  async rateFlashcardDeck(
    @Param('deckId') deckId: string,
    @Param('userId') userId: string,
    @Body() dto: { rating: number; review?: string },
  ) {
    return this.vocabularyService.rateFlashcardDeck(userId, deckId, dto.rating, dto.review);
  }

  @Post('flashcards/decks/:deckId/fork/:userId')
  async forkFlashcardDeck(@Param('deckId') deckId: string, @Param('userId') userId: string) {
    return this.vocabularyService.forkFlashcardDeck(userId, deckId);
  }

  @Post('flashcards/decks/:deckId/enroll/:userId')
  async enrollDeck(@Param('deckId') deckId: string, @Param('userId') userId: string) {
    return this.vocabularyService.enrollDeck(userId, deckId);
  }

  @Get('flashcards/enrollments/my/:userId')
  async getUserDeckEnrollments(@Param('userId') userId: string) {
    return this.vocabularyService.getUserDeckEnrollments(userId);
  }

  @Post('reviews/start/:userId')
  async startReviewSession(@Param('userId') userId: string, @Body() dto: any) {
    return this.vocabularyService.startReviewSession(userId, dto);
  }

  @Post('reviews/:sessionId/submit/:userId')
  async submitReviewSession(
    @Param('sessionId') sessionId: string,
    @Param('userId') userId: string,
    @Body() dto: any,
  ) {
    return this.vocabularyService.submitReviewSession(userId, sessionId, dto);
  }

  @Get('progress/my/:userId')
  async getUserVocabProgress(@Param('userId') userId: string, @Query('status') status?: string) {
    return this.vocabularyService.getUserVocabProgress(userId, status);
  }

  @Get('settings/:userId')
  async getLearningSettings(@Param('userId') userId: string) {
    return this.vocabularyService.getLearningSettings(userId);
  }

  @Put('settings/:userId')
  async updateLearningSettings(@Param('userId') userId: string, @Body() dto: any) {
    return this.vocabularyService.updateLearningSettings(userId, dto);
  }

  // ==================== SAVED VOCABULARY (Saved by Meaning) ====================

  /**
   * Lưu một meaning vào danh sách đã lưu
   * POST /vocabulary/saved
   */
  @Post('saved')
  async saveVocabulary(
    @Body() dto: { lexical_item_id: string; meaning_index: number },
    @Query('user_id') userId: string,
  ) {
    if (!userId) {
      throw new Error('Unauthorized: user_id is required');
    }
    return this.userVocabularyItemService.saveVocabulary(userId, dto.lexical_item_id, dto.meaning_index);
  }

  /**
   * Xóa một meaning khỏi danh sách đã lưu
   * DELETE /vocabulary/saved/:lexicalItemId/:meaningIndex
   */
  @Delete('saved/:lexicalItemId/:meaningIndex')
  async unsaveVocabulary(
    @Param('lexicalItemId') lexicalItemId: string,
    @Param('meaningIndex') meaningIndex: number,
    @Query('user_id') userId: string,
  ) {
    if (!userId) {
      throw new Error('Unauthorized: user_id is required');
    }
    return this.userVocabularyItemService.unsaveVocabulary(userId, lexicalItemId, meaningIndex);
  }

  /**
   * Lấy danh sách từ đã lưu của user (có pagination)
   * GET /vocabulary/saved?user_id=xxx&page=1&limit=20
   */
  @Get('saved')
  async getSavedVocabulary(
    @Query('user_id') userId: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    if (!userId) {
      // Return empty result for unauthenticated users
      return { items: [], pagination: { page: 1, limit: 20, total: 0, total_pages: 0 } };
    }
    // Parse string params to integers
    const parsedPage = page ? parseInt(page, 10) : 1;
    const parsedLimit = limit ? parseInt(limit, 10) : 20;
    return this.userVocabularyItemService.getSavedVocabulary(userId, parsedPage, parsedLimit);
  }

  /**
   * Kiểm tra một meaning có được lưu không
   * GET /vocabulary/saved/check?user_id=xxx&lexical_item_id=xxx&meaning_index=0
   */
  @Get('saved/check')
  async checkVocabularySaved(
    @Query('user_id') userId: string,
    @Query('lexical_item_id') lexicalItemId: string,
    @Query('meaning_index') meaningIndex?: string,
  ) {
    if (!userId) {
      return false;
    }
    const parsedIndex = meaningIndex ? parseInt(meaningIndex, 10) : 0;
    return this.userVocabularyItemService.isVocabularySaved(userId, lexicalItemId, parsedIndex);
  }

  /**
   * Lấy danh sách saved meaning indices cho một vocabulary
   * GET /vocabulary/saved/indices?user_id=xxx&lexical_item_id=xxx
   */
  @Get('saved/indices')
  async getSavedMeaningIndices(
    @Query('user_id') userId: string,
    @Query('lexical_item_id') lexicalItemId: string,
  ) {
    if (!userId) {
      return [];
    }
    return this.userVocabularyItemService.getSavedMeaningIndices(userId, lexicalItemId);
  }
}