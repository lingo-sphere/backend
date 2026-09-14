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
import { FileInterceptor } from '@nestjs/platform-express';
import { VocabularyServiceService } from '@apps/vocabulary-service/src/vocabulary-service.service';
import { DiscoveryClientService } from '@libs/config/src';
import {
  CreateLexicalItemDto,
  UpdateLexicalItemDto,
  SearchVocabularyDto,
  IngestVocabularyDto,
  BatchIngestVocabularyDto,
  GetByCefrLevelDto,
  GetByLexicalTypeDto,
  GetRandomWordsDto,
  CreateMeaningDto,
  UpdateMeaningDto,
  ReorderMeaningsDto,
  CreateExampleDto,
  UpdateExampleDto,
} from '@apps/vocabulary-service/src/dto/lexical-item.dto';
import { UpdateIpaSymbolDto } from '@apps/vocabulary-service/src/dto/ipa-symbol.dto';
import { CreateTopicDto } from '@apps/vocabulary-service/src/dto/topic.dto';

@Controller('vocabulary')
@UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
export class VocabularyServiceController {
  private readonly logger = new Logger(VocabularyServiceController.name);

  constructor(
    private readonly vocabularyService: VocabularyServiceService,
    private readonly discoveryClient: DiscoveryClientService,
  ) { }

  // ==================== LEXICAL ITEMS ====================

  @Get('hello')
  getHello(): string {
    return this.vocabularyService.getHello();
  }

  // --- CRUD ---

  @Post('lexical-items')
  async createLexicalItem(@Body() dto: CreateLexicalItemDto) {
    return this.vocabularyService.createLexicalItem(dto);
  }

  @Get('lexical-items')
  async listLexicalItems(@Query() query: SearchVocabularyDto) {
    return this.vocabularyService.listLexicalItems(query);
  }

  @Get('lexical-items/search')
  async searchVocabulary(@Query() query: SearchVocabularyDto, @Query('userId') userId?: string) {
    return this.vocabularyService.searchVocabulary(query, userId);
  }

  @Get('lexical-items/by-cefr/:level')
  async getLexicalItemsByCefrLevel(
    @Param('level') level: string,
    @Query() query: Partial<GetByCefrLevelDto>,
  ) {
    return this.vocabularyService.getLexicalItemsByCefrLevel({ cefr_level: level, ...query });
  }

  @Get('lexical-items/by-lexical-type/:type')
  async getLexicalItemsByLexicalType(
    @Param('type') type: string,
    @Query() query: Partial<GetByLexicalTypeDto>,
  ) {
    return this.vocabularyService.getLexicalItemsByLexicalType({ lexical_type: type, ...query });
  }

  @Get('lexical-items/random')
  async getRandomWords(@Query() query: GetRandomWordsDto) {
    return this.vocabularyService.getRandomWords(query);
  }

  @Get('lexical-items/:id')
  async getLexicalItemById(@Param('id') id: string) {
    return this.vocabularyService.getLexicalItemById(id);
  }

  @Put('lexical-items/:id')
  async updateLexicalItem(@Param('id') id: string, @Body() dto: UpdateLexicalItemDto) {
    return this.vocabularyService.updateLexicalItem(id, dto);
  }

  @Delete('lexical-items/:id')
  async deleteLexicalItem(@Param('id') id: string) {
    return this.vocabularyService.deleteLexicalItem(id);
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

  // ==================== INGESTION ====================

  @Post('ingest')
  async ingestVocabulary(@Body() dto: IngestVocabularyDto) {
    return this.vocabularyService.ingestVocabulary(dto);
  }

  @Post('ingest/batch')
  async ingestVocabularyBatch(@Body() dto: BatchIngestVocabularyDto) {
    return this.vocabularyService.ingestVocabularyBatch(dto);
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
}
