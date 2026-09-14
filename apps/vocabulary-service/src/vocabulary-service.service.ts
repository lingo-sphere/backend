// Facade Service điều phối từ vựng, ngữ pháp, bộ thẻ flashcard và tiến độ học tập từ mới.

import { Injectable } from '@nestjs/common';
import {
  CreateLexicalItemDto,
  UpdateLexicalItemDto,
  SearchVocabularyDto,
  IngestVocabularyDto as DtoIngestVocabularyDto,
  IngestVocabularyResultDto as DtoIngestVocabularyResultDto,
  BatchIngestVocabularyDto as DtoBatchIngestVocabularyDto,
  BatchIngestVocabularyResultDto as DtoBatchIngestVocabularyResultDto,
  PaginatedResult,
  CreateMeaningDto,
  UpdateMeaningDto,
  ReorderMeaningsDto,
  CreateExampleDto,
  UpdateExampleDto,
  GetByCefrLevelDto,
  GetByLexicalTypeDto,
  GetRandomWordsDto,
} from '@apps/vocabulary-service/src/dto/lexical-item.dto';
import { IngestVocabularyDto, IngestVocabularyResultDto, BatchIngestVocabularyDto, BatchIngestVocabularyResultDto } from '@apps/vocabulary-service/src/dto/ingestion.dto';
import { UpdateIpaSymbolDto } from '@apps/vocabulary-service/src/dto/ipa-symbol.dto';
import { CreateTopicDto } from '@apps/vocabulary-service/src/dto/topic.dto';
import { CreateGrammarPointDto } from '@apps/vocabulary-service/src/dto/grammar-point.dto';
import { AddFlashcardDto, CreateFlashcardDeckDto } from '@apps/vocabulary-service/src/dto/flashcard-deck.dto';
import { StartReviewSessionDto, SubmitReviewSessionDto } from '@apps/vocabulary-service/src/dto/review-session.dto';
import { UpdateLearningSettingsDto } from '@apps/vocabulary-service/src/dto/learning-settings.dto';
import { LexicalService } from '@apps/vocabulary-service/src/services/lexical.service';
import { GrammarService } from '@apps/vocabulary-service/src/services/grammar.service';
import { FlashcardService } from '@apps/vocabulary-service/src/services/flashcard.service';
import { VocabStudyService } from '@apps/vocabulary-service/src/services/vocab-study.service';
import { VocabularyIngestionService } from '@apps/vocabulary-service/src/services/vocabulary-ingestion.service';
import { IpaService } from '@apps/vocabulary-service/src/services/ipa.service';
import { LexicalItem } from '@apps/vocabulary-service/src/schemas/lexical-item.schema';

@Injectable()
export class VocabularyServiceService {
  constructor(
    private readonly lexicalService: LexicalService,
    private readonly grammarService: GrammarService,
    private readonly flashcardService: FlashcardService,
    private readonly vocabStudyService: VocabStudyService,
    private readonly ingestionService: VocabularyIngestionService,
    private readonly ipaService: IpaService,
  ) {}

  getHello(): string {
    return 'Vocabulary & Flashcards Knowledge Engine Running!';
  }

  // ==================== LEXICAL ITEMS ====================

  async createLexicalItem(dto: CreateLexicalItemDto) {
    return this.lexicalService.createLexicalItem(dto);
  }

  async listLexicalItems(dto: SearchVocabularyDto): Promise<PaginatedResult<LexicalItem>> {
    return this.lexicalService.listLexicalItems(dto);
  }

  async searchVocabulary(dto: SearchVocabularyDto, userId?: string) {
    return this.lexicalService.searchVocabulary(dto, userId);
  }

  async getLexicalItemsByCefrLevel(dto: GetByCefrLevelDto) {
    return this.lexicalService.getLexicalItemsByCefrLevel(dto);
  }

  async getLexicalItemsByLexicalType(dto: GetByLexicalTypeDto) {
    return this.lexicalService.getLexicalItemsByLexicalType(dto);
  }

  async getRandomWords(dto: GetRandomWordsDto) {
    return this.lexicalService.getRandomWords(dto);
  }

  async getLexicalItemById(id: string) {
    return this.lexicalService.getLexicalItemById(id);
  }

  async updateLexicalItem(id: string, dto: UpdateLexicalItemDto) {
    return this.lexicalService.updateLexicalItem(id, dto);
  }

  async deleteLexicalItem(id: string) {
    return this.lexicalService.deleteLexicalItem(id);
  }

  // ==================== MEANINGS ====================

  async addMeaningToLexicalItem(lexicalItemId: string, dto: CreateMeaningDto) {
    return this.lexicalService.addMeaningToLexicalItem(lexicalItemId, dto);
  }

  async getMeaningById(id: string) {
    return this.lexicalService.getMeaningById(id);
  }

  async updateMeaning(id: string, dto: UpdateMeaningDto) {
    return this.lexicalService.updateMeaning(id, dto);
  }

  async deleteMeaning(id: string) {
    return this.lexicalService.deleteMeaning(id);
  }

  async reorderMeanings(lexicalItemId: string, dto: ReorderMeaningsDto) {
    return this.lexicalService.reorderMeanings(lexicalItemId, dto);
  }

  // ==================== EXAMPLES ====================

  async addExampleToMeaning(meaningId: string, dto: CreateExampleDto) {
    return this.lexicalService.addExampleToMeaning(meaningId, dto);
  }

  async updateExample(id: string, dto: UpdateExampleDto) {
    return this.lexicalService.updateExample(id, dto);
  }

  async deleteExample(id: string) {
    return this.lexicalService.deleteExample(id);
  }

  // ==================== INGESTION ====================

  /**
   * Ingest a single vocabulary word
   * Flow: Dictionary lookup -> AI content generation -> Audio generation -> Save to DB
   * (Delegates to VocabularyIngestionService which communicates with AI Service and Media Service)
   */
  async ingestVocabulary(dto: DtoIngestVocabularyDto): Promise<DtoIngestVocabularyResultDto> {
    // Convert from lexical-item.dto to ingestion.dto
    const ingestionDto: IngestVocabularyDto = {
      word: dto.word,
      lexical_type: dto.lexical_type,
      phrase_type: (dto as any).phrase_type,
      cefr_level: dto.cefr_level,
      frequency_rank: (dto as any).frequency_rank,
      source: (dto as any).source,
      skip_existing: (dto as any).skip_existing,
    };
    return this.ingestionService.ingestVocabulary(ingestionDto);
  }

  /**
   * Batch ingest multiple vocabulary words
   */
  async ingestVocabularyBatch(dto: DtoBatchIngestVocabularyDto): Promise<DtoBatchIngestVocabularyResultDto> {
    // Convert from lexical-item.dto to ingestion.dto
    const ingestionDtos: IngestVocabularyDto[] = dto.items.map((item) => ({
      word: item.word,
      lexical_type: item.lexical_type,
      phrase_type: (item as any).phrase_type,
      cefr_level: item.cefr_level,
      frequency_rank: (item as any).frequency_rank,
      source: (item as any).source,
      skip_existing: item.skip_existing,
    }));
    return this.ingestionService.ingestVocabularyBatch(ingestionDtos);
  }

  // ==================== IPA & TOPICS ====================

  async getAllIpaSymbols(symbolType?: string) {
    return this.ipaService.getAllIpaSymbols(symbolType);
  }

  async getIpaSymbolById(id: string) {
    return this.ipaService.getIpaSymbolById(id);
  }

  async updateIpaSymbol(id: string, dto: UpdateIpaSymbolDto) {
    return this.ipaService.updateIpaSymbol(id, dto);
  }

  async createTopic(dto: CreateTopicDto) {
    return this.lexicalService.createTopic(dto);
  }

  async getAllTopics(cefrLevel?: string) {
    return this.lexicalService.getAllTopics(cefrLevel);
  }

  async getTopicById(id: string) {
    return this.lexicalService.getTopicById(id);
  }

  // ==================== GRAMMAR ====================

  async createGrammarPoint(dto: CreateGrammarPointDto) {
    return this.grammarService.createGrammarPoint(dto);
  }

  async getAllGrammarPoints(grammarType?: string, cefrLevel?: string, isFeatured?: boolean) {
    return this.grammarService.getAllGrammarPoints(grammarType, cefrLevel, isFeatured);
  }

  async getGrammarPointById(id: string) {
    return this.grammarService.getGrammarPointById(id);
  }

  async getGrammarPointBySlug(slug: string) {
    return this.grammarService.getGrammarPointBySlug(slug);
  }

  // ==================== FLASHCARDS ====================

  async createFlashcardDeck(dto: CreateFlashcardDeckDto, creatorId?: string) {
    return this.flashcardService.createFlashcardDeck(dto, creatorId);
  }

  async getAllFlashcardDecks(topicId?: string, cefrLevel?: string) {
    return this.flashcardService.getAllFlashcardDecks(topicId, cefrLevel);
  }

  async getFlashcardDeckById(id: string) {
    return this.flashcardService.getFlashcardDeckById(id);
  }

  async addCardToDeck(deckId: string, dto: AddFlashcardDto) {
    return this.flashcardService.addCardToDeck(deckId, dto);
  }

  async enrollDeck(userId: string, deckId: string) {
    return this.flashcardService.enrollDeck(userId, deckId);
  }

  async getUserDeckEnrollments(userId: string) {
    return this.flashcardService.getUserDeckEnrollments(userId);
  }

  async explorePublicDecks(search?: string, topicId?: string, cefrLevel?: string, sortBy: 'rating' | 'popular' | 'newest' = 'popular') {
    return this.flashcardService.explorePublicDecks(search, topicId, cefrLevel, sortBy);
  }

  async rateFlashcardDeck(userId: string, deckId: string, rating: number, review?: string) {
    return this.flashcardService.rateFlashcardDeck(userId, deckId, rating, review);
  }

  async forkFlashcardDeck(userId: string, deckId: string) {
    return this.flashcardService.forkFlashcardDeck(userId, deckId);
  }

  // ==================== STUDY ====================

  async startReviewSession(userId: string, dto: StartReviewSessionDto) {
    return this.vocabStudyService.startReviewSession(userId, dto);
  }

  async submitReviewSession(userId: string, sessionId: string, dto: SubmitReviewSessionDto) {
    return this.vocabStudyService.submitReviewSession(userId, sessionId, dto);
  }

  async getUserVocabProgress(userId: string, status?: string) {
    return this.vocabStudyService.getUserVocabProgress(userId, status);
  }

  async getLearningSettings(userId: string) {
    return this.vocabStudyService.getLearningSettings(userId);
  }

  async updateLearningSettings(userId: string, dto: UpdateLearningSettingsDto) {
    return this.vocabStudyService.updateLearningSettings(userId, dto);
  }
}
