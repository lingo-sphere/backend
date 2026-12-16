import { VocabularyPackageService } from './services/vocabulary-package.service';
import { SpeakingWordSource } from '@libs/common/src/utils/speaking-vocabulary.util';
import type {} from 'multer';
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
  Patch,
  Post,
  Put,
  Query,
  UsePipes,
  ValidationPipe,
  UseInterceptors,
  UploadedFile,
  Logger,
} from '@nestjs/common';
import {
  CreateGrammarPointAdminDto,
  UpdateGrammarPointAdminDto,
  GrammarAdminQueryDto,
} from '@apps/vocabulary-service/src/dto/grammar-point-admin.dto';
import {
  CreateToeicTipAdminDto,
  UpdateToeicTipAdminDto,
  ToeicTipAdminQueryDto,
} from '@apps/vocabulary-service/src/dto/toeic-tip-admin.dto';
import { UserVocabularyItemService } from '@apps/vocabulary-service/src/services/user-vocabulary-item.service';
import { LearningEngineService } from '@apps/vocabulary-service/src/services/learning-engine.service';
import { UserWrongWordService } from '@apps/vocabulary-service/src/services/user-wrong-word.service';
import { VocabularyDashboardService } from '@apps/vocabulary-service/src/services/vocabulary-dashboard.service';
import { GrammarService } from '@apps/vocabulary-service/src/services/grammar.service';
import { ToeicTipService } from '@apps/vocabulary-service/src/services/toeic-tip.service';
import { Public, normalizeToRelativePath } from '@libs/common/src';
import { FileInterceptor } from '@nestjs/platform-express';
import { VocabularyServiceService } from '@apps/vocabulary-service/src/vocabulary-service.service';
import { DiscoveryClientService } from '@libs/config/src';
import {
  CreateVocabularyDto,
  UpdateVocabularyDto,
  SearchVocabularyDto,
  CreateMeaningDto,
  UpdateMeaningDto,
  ReorderMeaningsDto,
  CreateExampleDto,
  UpdateExampleDto,
  LookupQueryDto,
  SaveSearchHistoryDto,
} from '@apps/vocabulary-service/src/dto/vocabulary.dto';
import { UpdateIpaSymbolDto } from '@apps/vocabulary-service/src/dto/ipa-symbol.dto';
import { IpaService } from './services/ipa.service';
import {
  IpaAdminQueryDto,
  IpaRevisionDto,
  validatedInput,
} from '@libs/common/src/utils/ipa-admin.util';
import { CreateTopicDto } from '@apps/vocabulary-service/src/dto/topic.dto';

@Controller('vocabulary')
@UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
export class VocabularyServiceController {
  private readonly logger = new Logger(VocabularyServiceController.name);

  constructor(
    private readonly ipaAdminService: IpaService,
    private readonly vocabularyService: VocabularyServiceService,
    private readonly discoveryClient: DiscoveryClientService,
    private readonly userVocabularyItemService: UserVocabularyItemService,
    private readonly learningEngine: LearningEngineService,
    private readonly wrongWordService: UserWrongWordService,
    private readonly dashboardService: VocabularyDashboardService,
    private readonly grammarService: GrammarService,
    private readonly toeicTipService: ToeicTipService,
    private readonly vocabularyPackages: VocabularyPackageService,
  ) {}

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
    return this.vocabularyService.listAllVocabularies({
      l: level,
      limit,
      cursor,
    });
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
  async searchVocabulary(
    @Query() query: SearchVocabularyDto,
    @Query('userId') userId?: string,
  ) {
    return this.vocabularyService.searchVocabulary(query, userId);
  }

  @Post('lexical-items/contribute')
  async contributeLexicalItem(@Body() dto: CreateVocabularyDto) {
    const created = await this.vocabularyService.contributeLexicalItem(dto);
    const word = created?.word || dto.w || dto.word || '';
    const cefr = created?.cefr_level || dto.l || dto.cefr_level || 'B1';
    if (created?.id && word) {
      await Promise.allSettled([
        this.autoGenerateAudio({
          lexical_item_id: created.id,
          word,
          accent: 'us',
          cefr_level: cefr,
        }),
        this.autoGenerateAudio({
          lexical_item_id: created.id,
          word,
          accent: 'uk',
          cefr_level: cefr,
        }),
      ]);
      return this.vocabularyService.getLexicalItemById(created.id);
    }
    return created;
  }

  @Get('lexical-items/contributions')
  async listPendingContributions(
    @Query('q') q?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.vocabularyService.listPendingContributions({ q, page, limit });
  }

  @Post('lexical-items/:id/approve')
  async approveContribution(@Param('id') id: string) {
    return this.vocabularyService.approveContribution(id);
  }

  @Delete('lexical-items/:id/reject')
  async rejectContribution(@Param('id') id: string) {
    return this.vocabularyService.rejectContribution(id);
  }

  @Post('lexical-items/bulk-import')
  async bulkImportLexicalItems(
    @Body() body: { items: any[]; auto_generate_audio?: boolean },
  ) {
    const result = await this.vocabularyService.bulkImportLexicalItems(body?.items || []);
    const shouldGenerateAudio = body?.auto_generate_audio !== false;

    if (shouldGenerateAudio && result.createdItems.length > 0) {
      const CONCURRENCY = 3;
      for (let i = 0; i < result.createdItems.length; i += CONCURRENCY) {
        const chunk = result.createdItems.slice(i, i + CONCURRENCY);
        await Promise.allSettled(
          chunk.flatMap((entry) => {
            const jobs: Promise<any>[] = [];
            if (entry.needs_audio_us) {
              jobs.push(
                this.autoGenerateAudio({
                  lexical_item_id: entry.id,
                  word: entry.word,
                  accent: 'us',
                  cefr_level: entry.cefr_level,
                }),
              );
            }
            if (entry.needs_audio_uk) {
              jobs.push(
                this.autoGenerateAudio({
                  lexical_item_id: entry.id,
                  word: entry.word,
                  accent: 'uk',
                  cefr_level: entry.cefr_level,
                }),
              );
            }
            return jobs;
          }),
        );
      }
    }

    return {
      total: result.total,
      success: result.success,
      duplicate: result.duplicate,
      failed: result.failed,
      errors: result.errors,
    };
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
  async updateLexicalItem(
    @Param('id') id: string,
    @Body() dto: UpdateVocabularyDto,
  ) {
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
    const mediaService = await this.discoveryClient.resolveService(
      'media-service',
    );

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
    await this.vocabularyService.updateLexicalItem(id, {
      [audioField]: result.storage_key,
    });

    return {
      url: result.public_url,
      storage_key: result.storage_key,
    };
  }

  @Post('audio/auto-generate')
  async autoGenerateAudio(
    @Body()
    body: {
      lexical_item_id?: string;
      word?: string;
      accent?: 'us' | 'uk' | 'au';
      cefr_level?: string;
    },
  ) {
    const { lexical_item_id, accent = 'us' } = body;
    let effectiveWord = typeof body.word === 'string' ? body.word.trim() : '';

    try {
      let effectiveLevel = body.cefr_level;
      if ((!effectiveWord || !effectiveLevel) && lexical_item_id) {
        try {
          const vocab = await this.vocabularyService.getLexicalItemById(
            lexical_item_id,
          );
          if (!effectiveWord) {
            effectiveWord =
              String((vocab as any)?.word || (vocab as any)?.w || '').trim();
          }
          if (!effectiveLevel) {
            effectiveLevel = (vocab as any)?.cefr_level;
            const audioSample =
              (vocab as any)?.audio_url_uk ||
              (vocab as any)?.uk ||
              (vocab as any)?.audio_url_us ||
              (vocab as any)?.us;
            if (!effectiveLevel && typeof audioSample === 'string') {
              const m = audioSample.match(/\/(A1|A2|B1|B2|C1|C2)\//i);
              if (m) effectiveLevel = m[1];
            }
          }
        } catch {
          // ignore lookup error
        }
      }

      if (!effectiveWord) {
        return { success: false, message: 'Word is required' };
      }

      effectiveLevel = (effectiveLevel || 'B1').toUpperCase();

      const result = await this.discoveryClient.callService<{
        success: boolean;
        audio_url_us?: string;
        audio_url_uk?: string;
        audio_url_au?: string;
        error?: string;
      }>(
        'media-service',
        '/media/vocabulary/audio/generate',
        {
          method: 'POST',
          timeout: 60000,
          body: {
            word: effectiveWord,
            accent: (accent || 'us').toLowerCase(),
            cefr_level: effectiveLevel,
          },
        },
      );
      if (!result) {
        return {
          success: false,
          message: 'Không tạo được âm thanh. Vui lòng thử lại sau.',
        };
      }

      if (lexical_item_id && result.success) {
        const updateData: any = {};
        if (result.audio_url_us)
          updateData.us = normalizeToRelativePath(result.audio_url_us);
        if (result.audio_url_uk)
          updateData.uk = normalizeToRelativePath(result.audio_url_uk);
        if (result.audio_url_au)
          updateData.au = normalizeToRelativePath(result.audio_url_au);
        if (Object.keys(updateData).length > 0) {
          await this.vocabularyService.updateLexicalItem(
            lexical_item_id,
            updateData,
          );
        }
      }

      return result;
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Không tạo được âm thanh';
      this.logger.error(`[autoGenerateAudio] Error: ${message}`);
      return { success: false, message };
    }
  }

  // ==================== MEANINGS ====================

  @Post('lexical-items/:id/meanings')
  async addMeaningToLexicalItem(
    @Param('id') id: string,
    @Body() dto: CreateMeaningDto,
  ) {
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
  async reorderMeanings(
    @Param('id') id: string,
    @Body() dto: ReorderMeaningsDto,
  ) {
    return this.vocabularyService.reorderMeanings(id, dto);
  }

  // ==================== EXAMPLES ====================

  @Post('meanings/:meaningId/examples')
  async addExampleToMeaning(
    @Param('meaningId') meaningId: string,
    @Body() dto: CreateExampleDto,
  ) {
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

  @Get('admin/ipa-symbols')
  listAdminIpa(@Query() query: IpaAdminQueryDto) {
    return this.ipaAdminService.listAdminSymbols(query);
  }

  @Get('admin/ipa-symbols/:id')
  getAdminIpa(@Param('id') id: string) {
    return this.ipaAdminService.getAdminSymbol(id);
  }

  @Put('admin/ipa-symbols/:id')
  async updateAdminIpa(
    @Param('id') id: string,
    @Body() dto: UpdateIpaSymbolDto,
  ) {
    validatedInput(IpaRevisionDto, {
      expected_revision: dto.expected_revision,
    });
    await this.ipaAdminService.updateIpaSymbol(id, dto);
    return this.ipaAdminService.getAdminSymbol(id);
  }

  @Get('ipa-symbols')
  async getAllIpaSymbols(@Query('symbol_type') symbolType?: string) {
    return this.vocabularyService.getAllIpaSymbols(symbolType);
  }

  @Get('ipa-symbols/:id')
  async getIpaSymbolById(@Param('id') id: string) {
    return this.vocabularyService.getIpaSymbolById(id);
  }

  @Put('ipa-symbols/:id')
  async updateIpaSymbol(
    @Param('id') id: string,
    @Body() dto: UpdateIpaSymbolDto,
  ) {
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
    const mediaService = await this.discoveryClient.resolveService(
      'media-service',
    );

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

    const fieldToUpdate =
      audioType === 'symbol' ? 'audio_url' : 'example_audio_url';
    const relativeStorageKey =
      uploadResult.storage_key || normalizeToRelativePath(uploadResult.url);

    await this.vocabularyService.updateIpaSymbol(id, {
      [fieldToUpdate]: relativeStorageKey,
    } as UpdateIpaSymbolDto);

    return {
      success: true,
      url: relativeStorageKey,
      storage_key: relativeStorageKey,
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

  @Put('topics/:id')
  async updateTopic(@Param('id') id: string, @Body() dto: any) {
    return this.vocabularyService.updateTopic(id, dto);
  }

  @Delete('topics/:id')
  async deleteTopic(@Param('id') id: string) {
    return this.vocabularyService.deleteTopic(id);
  }

  // ==================== EXISTING ENDPOINTS (giữ nguyên) ====================

  @Post('flashcards/decks')
  async createFlashcardDeck(
    @Body() dto: any,
    @Query('creatorId') creatorId?: string,
    @Query('role') role?: string,
  ) {
    return this.vocabularyService.createFlashcardDeck(dto, creatorId, role);
  }

  @Get('admin/flashcards/decks')
  async getAdminFlashcardDecks(
    @Query('userId') userId?: string,
    @Query('role') role?: string,
  ) {
    return this.vocabularyService.getAdminFlashcardDecks(userId, role);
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
    return this.vocabularyService.explorePublicDecks(
      search,
      topicId,
      cefrLevel,
      sortBy,
    );
  }

  @Public()
  @Get('flashcards/decks/free-limits')
  async getFreeDeckLimits() {
    return this.vocabularyService.getFreeDeckLimits();
  }

  @Get('flashcards/decks/:id')
  async getFlashcardDeckById(
    @Param('id') id: string,
    @Query('userId') userId?: string,
    @Query('role') role?: string,
  ) {
    return this.vocabularyService.getFlashcardDeckById(id, userId, role);
  }

  @Put('flashcards/decks/:id')
  async updateFlashcardDeck(
    @Param('id') id: string,
    @Body() dto: any,
    @Query('userId') userId?: string,
    @Query('role') role?: string,
  ) {
    return this.vocabularyService.updateFlashcardDeck(id, dto, userId, role);
  }

  @Get('flashcards/decks/:id/savers-count')
  async getDeckSaversCount(
    @Param('id') id: string,
    @Query('userId') userId?: string,
    @Query('role') role?: string,
  ) {
    return this.vocabularyService.getDeckSaversCount(id, userId, role);
  }

  @Post('flashcards/decks/:deckId/cards')
  async addCardToDeck(
    @Param('deckId') deckId: string,
    @Body() dto: any,
    @Query('userId') userId?: string,
    @Query('role') role?: string,
  ) {
    return this.vocabularyService.addCardToDeck(deckId, dto, userId, role);
  }

  @Delete('flashcards/decks/:deckId/cards/:cardId')
  async removeCardFromDeck(
    @Param('deckId') deckId: string,
    @Param('cardId') cardId: string,
    @Query('userId') userId?: string,
    @Query('role') role?: string,
  ) {
    return this.vocabularyService.removeCardFromDeck(
      deckId,
      cardId,
      userId,
      role,
    );
  }

  @Post('flashcards/decks/:deckId/rate/:userId')
  async rateFlashcardDeck(
    @Param('deckId') deckId: string,
    @Param('userId') userId: string,
    @Body() dto: { rating: number; review?: string },
    @Query('role') role?: string,
  ) {
    return this.vocabularyService.rateFlashcardDeck(
      userId,
      deckId,
      dto.rating,
      dto.review,
      role,
    );
  }

  @Post('flashcards/decks/:deckId/fork/:userId')
  async forkFlashcardDeck(
    @Param('deckId') deckId: string,
    @Param('userId') userId: string,
    @Query('role') role?: string,
  ) {
    return this.vocabularyService.forkFlashcardDeck(userId, deckId, role);
  }

  @Delete('flashcards/decks/:id')
  async deleteFlashcardDeck(
    @Param('id') id: string,
    @Query('userId') userId?: string,
    @Query('role') role?: string,
  ) {
    return this.vocabularyService.deleteFlashcardDeck(id, userId, role);
  }

  @Post('flashcards/decks/:deckId/enroll/:userId')
  async enrollDeck(
    @Param('deckId') deckId: string,
    @Param('userId') userId: string,
    @Query('role') role?: string,
  ) {
    return this.vocabularyService.enrollDeck(userId, deckId, role);
  }

  @Delete('flashcards/decks/:deckId/enroll/:userId')
  async unenrollDeck(
    @Param('deckId') deckId: string,
    @Param('userId') userId: string,
  ) {
    return this.vocabularyService.unenrollDeck(userId, deckId);
  }

  @Get('flashcards/enrollments/my/:userId')
  async getUserDeckEnrollments(@Param('userId') userId: string) {
    return this.vocabularyService.getUserDeckEnrollments(userId);
  }

  @Post('reviews/start/:userId')
  async startReviewSession(@Param('userId') userId: string, @Body() dto: any) {
    return this.learningEngine.startSession(userId, {
      source_type: dto.deck_id ? 'DECK' : 'DUE_SRS',
      source_id: dto.deck_id,
      session_mode: dto.session_mode || 'SMART_ADAPTIVE',
      session_type: 'REVIEW',
      session_key: dto.session_key,
    });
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
  async getUserVocabProgress(
    @Param('userId') userId: string,
    @Query('status') status?: string,
  ) {
    return this.vocabularyService.getUserVocabProgress(userId, status);
  }

  @Get('settings/:userId')
  async getLearningSettings(@Param('userId') userId: string) {
    return this.vocabularyService.getLearningSettings(userId);
  }

  @Put('settings/:userId')
  async updateLearningSettings(
    @Param('userId') userId: string,
    @Body() dto: any,
  ) {
    return this.vocabularyService.updateLearningSettings(userId, dto);
  }

  @Get('daily-progress/:userId')
  async getDailyProgress(@Param('userId') userId: string) {
    return this.vocabularyService.getDailyProgress(userId);
  }

  // ==================== SAVED VOCABULARY (Saved by Meaning) ====================

  @Post('internal/saved-from-speaking/:userId')
  saveFromSpeaking(@Param('userId') userId: string, @Body() body: { lexical_item_id: string; meaning_index: number; confirm_word?: boolean; source: SpeakingWordSource }) { return this.userVocabularyItemService.saveFromSpeaking(userId, body); }

  @Post('saved/speaking-status')
  speakingSavedStatus(@Query('user_id') userId: string, @Body() body: { source_keys: string[] }) { return this.userVocabularyItemService.speakingSavedStatus(userId, body.source_keys); }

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
    return this.userVocabularyItemService.saveVocabulary(
      userId,
      dto.lexical_item_id,
      dto.meaning_index,
    );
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
    return this.userVocabularyItemService.unsaveVocabulary(
      userId,
      lexicalItemId,
      meaningIndex,
    );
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
    @Query('search') search?: string,
  ) {
    if (!userId) {
      // Return empty result for unauthenticated users
      return {
        items: [],
        pagination: { page: 1, limit: 20, total: 0, total_pages: 0 },
      };
    }
    // Parse string params to integers
    const parsedPage = page ? parseInt(page, 10) : 1;
    const parsedLimit = limit ? parseInt(limit, 10) : 20;
    return this.userVocabularyItemService.getSavedVocabulary(
      userId,
      parsedPage,
      parsedLimit,
      search,
    );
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
    return this.userVocabularyItemService.isVocabularySaved(
      userId,
      lexicalItemId,
      parsedIndex,
    );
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
    return this.userVocabularyItemService.getSavedMeaningIndices(
      userId,
      lexicalItemId,
    );
  }

  @Post('flashcards/package/check-decks/:userId')
  async checkPackageDecks(
    @Param('userId') userId: string,
    @Body() dto: { words?: unknown },
    @Query('role') role?: string,
  ) {
    return this.vocabularyPackages.checkDecks(userId, dto, role);
  }

  @Post('flashcards/package/:userId')
  async packageVocabulary(
    @Param('userId') userId: string,
    @Body() dto: any,
    @Query('role') role?: string,
  ) {
    return this.vocabularyPackages.apply(userId, dto, role);
  }
  @Get('learning-sessions/user/:userId')
  async listLearningSessions(
    @Param('userId') userId: string,
    @Query('page') page?: string,
  ) {
    return this.learningEngine.listSessions(userId, Number(page) || 1);
  }
  @Get('learning-sessions/:sessionId/state/:userId')
  async readLearningSession(
    @Param('userId') userId: string,
    @Param('sessionId') id: string,
    @Query('role') role?: string,
  ) {
    return this.learningEngine.getSession(userId, id, role);
  }
  @Put('learning-sessions/:sessionId/state/:userId')
  async saveLearningSession(
    @Param('userId') userId: string,
    @Param('sessionId') id: string,
    @Body() dto: any,
    @Query('role') role?: string,
  ) {
    return this.learningEngine.saveSession(userId, id, dto, role);
  }

  // ==================== LEARNING SESSIONS (Adaptive Engine) ====================

  @Post('learning-sessions/:userId')
  async startLearningSession(
    @Param('userId') userId: string,
    @Body() dto: any,
    @Query('role') role?: string,
  ) {
    return this.learningEngine.startSession(userId, dto, role);
  }

  @Get('learning-sessions/:sessionId/next/:userId')
  async getNextLearningQuestion(
    @Param('sessionId') sessionId: string,
    @Param('userId') userId: string,
    @Query('mode') mode?: string,
    @Query('vocabId') vocabId?: string,
    @Query('role') role?: string,
  ) {
    return this.learningEngine.getNextQuestion(
      userId,
      sessionId,
      mode,
      vocabId,
      role,
    );
  }

  @Post('learning-sessions/:sessionId/answers/:userId')
  async submitLearningAnswer(
    @Param('sessionId') sessionId: string,
    @Param('userId') userId: string,
    @Body() dto: any,
    @Query('role') role?: string,
  ) {
    return this.learningEngine.submitAnswer(userId, sessionId, dto, role);
  }

  @Post('learning-sessions/:sessionId/complete/:userId')
  async completeLearningSession(
    @Param('sessionId') sessionId: string,
    @Param('userId') userId: string,
    @Query('role') role?: string,
  ) {
    return this.learningEngine.completeSession(userId, sessionId, role);
  }

  // ==================== WRONG WORDS COLLECTION ====================

  @Get('wrong-words/:userId')
  async getWrongWords(
    @Param('userId') userId: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
  ) {
    const parsedPage = page ? parseInt(page, 10) : 1;
    const parsedLimit = limit ? parseInt(limit, 10) : 20;
    return this.wrongWordService.getWrongWords(
      userId,
      status,
      parsedPage,
      parsedLimit,
      search,
    );
  }

  // ==================== DASHBOARD & LEARNING ANALYTICS ====================

  @Get('dashboard/overview/:userId')
  async getDashboardOverview(@Param('userId') userId: string, @Query('period') period?: string) {
    return this.dashboardService.getDashboardOverview(userId, period);
  }

  // ==================== GRAMMAR POINTS ====================

  @Get('grammar-points')
  async getAllGrammarPoints(
    @Query('grammarType') grammarType?: string,
    @Query('cefrLevel') cefrLevel?: string,
    @Query('isFeatured') isFeatured?: string,
  ) {
    const featured =
      isFeatured === 'true' ? true : isFeatured === 'false' ? false : undefined;
    return this.grammarService.getAllGrammarPoints(
      grammarType,
      cefrLevel,
      featured,
    );
  }

  @Get('grammar-points/by-slug/:slug')
  async getGrammarPointBySlug(@Param('slug') slug: string) {
    return this.grammarService.getGrammarPointBySlug(slug);
  }

  @Get('grammar-points/:id')
  async getGrammarPointById(@Param('id') id: string) {
    return this.grammarService.getGrammarPointById(id);
  }

  // ==================== ADMIN GRAMMAR POINTS ====================

  @Get('admin/grammar-points')
  async getAdminGrammarPoints(@Query() query: GrammarAdminQueryDto) {
    return this.grammarService.getAdminGrammarPoints(query);
  }

  @Get('admin/grammar-points/:id')
  async getAdminGrammarPointById(@Param('id') id: string) {
    return this.grammarService.getAdminGrammarPointById(id);
  }

  @Post('admin/grammar-points')
  async createAdminGrammarPoint(@Body() dto: CreateGrammarPointAdminDto) {
    return this.grammarService.createAdminGrammarPoint(dto);
  }

  @Put('admin/grammar-points/:id')
  async updateAdminGrammarPoint(
    @Param('id') id: string,
    @Body() dto: UpdateGrammarPointAdminDto,
  ) {
    return this.grammarService.updateAdminGrammarPoint(id, dto);
  }

  @Patch('admin/grammar-points/:id/publish')
  async togglePublishGrammarPoint(
    @Param('id') id: string,
    @Body('is_published') is_published: boolean,
  ) {
    return this.grammarService.togglePublishGrammarPoint(
      id,
      Boolean(is_published),
    );
  }

  @Delete('admin/grammar-points/:id')
  async deleteAdminGrammarPoint(@Param('id') id: string) {
    return this.grammarService.deleteGrammarPoint(id);
  }

  @Post('admin/grammar-points/:id/upload-image')
  @UseInterceptors(FileInterceptor('file'))
  async uploadGrammarImage(
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.grammarService.uploadGrammarImage(id, file);
  }

  // ==================== TOEIC TIPS ====================

  @Get('toeic-tips')
  async getAllToeicTips(
    @Query('skill') skill?: string,
    @Query('part') part?: string,
  ) {
    return this.toeicTipService.getAllTips(skill, part);
  }

  @Get('toeic-tips/:id')
  async getToeicTipById(@Param('id') id: string) {
    return this.toeicTipService.getTipById(id);
  }

  // ==================== ADMIN TOEIC TIPS ====================

  @Get('admin/toeic-tips')
  async getAdminToeicTips(@Query() query: ToeicTipAdminQueryDto) {
    return this.toeicTipService.getAdminToeicTips(query);
  }

  @Get('admin/toeic-tips/:id')
  async getAdminToeicTipById(@Param('id') id: string) {
    return this.toeicTipService.getAdminTipById(id);
  }

  @Post('admin/toeic-tips')
  async createAdminToeicTip(@Body() dto: CreateToeicTipAdminDto) {
    return this.toeicTipService.createAdminToeicTip(dto);
  }

  @Put('admin/toeic-tips/:id')
  async updateAdminToeicTip(
    @Param('id') id: string,
    @Body() dto: UpdateToeicTipAdminDto,
  ) {
    return this.toeicTipService.updateAdminToeicTip(id, dto);
  }

  @Patch('admin/toeic-tips/:id/publish')
  async togglePublishToeicTip(
    @Param('id') id: string,
    @Body('is_published') is_published: boolean,
  ) {
    return this.toeicTipService.togglePublishToeicTip(
      id,
      Boolean(is_published),
    );
  }

  @Delete('admin/toeic-tips/:id')
  async deleteAdminToeicTip(@Param('id') id: string) {
    return this.toeicTipService.deleteToeicTip(id);
  }

  @Post('admin/toeic-tips/:id/upload-image')
  @UseInterceptors(FileInterceptor('file'))
  async uploadTipImage(
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.toeicTipService.uploadTipImage(id, file);
  }

  @Post('admin/users/:userId/reset')
  async resetUserData(@Param('userId') userId: string) {
    return this.vocabularyService.resetUserData(userId);
  }
}
