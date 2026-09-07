// Facade Service điều phối từ vựng, ngữ pháp, bộ thẻ flashcard và tiến độ học tập từ mới.

import { Injectable } from '@nestjs/common';
import { CreateLexicalItemDto, SearchVocabularyDto } from '@apps/vocabulary-service/src/dto/lexical-item.dto';
import { CreateIpaSymbolDto } from '@apps/vocabulary-service/src/dto/ipa-symbol.dto';
import { CreateTopicDto } from '@apps/vocabulary-service/src/dto/topic.dto';
import { CreateGrammarPointDto } from '@apps/vocabulary-service/src/dto/grammar-point.dto';
import { AddFlashcardDto, CreateFlashcardDeckDto } from '@apps/vocabulary-service/src/dto/flashcard-deck.dto';
import { StartReviewSessionDto, SubmitReviewSessionDto } from '@apps/vocabulary-service/src/dto/review-session.dto';
import { UpdateLearningSettingsDto } from '@apps/vocabulary-service/src/dto/learning-settings.dto';
import { LexicalService } from '@apps/vocabulary-service/src/services/lexical.service';
import { GrammarService } from '@apps/vocabulary-service/src/services/grammar.service';
import { FlashcardService } from '@apps/vocabulary-service/src/services/flashcard.service';
import { VocabStudyService } from '@apps/vocabulary-service/src/services/vocab-study.service';

@Injectable()
export class VocabularyServiceService {
  constructor(
    private readonly lexicalService: LexicalService,
    private readonly grammarService: GrammarService,
    private readonly flashcardService: FlashcardService,
    private readonly vocabStudyService: VocabStudyService,
  ) {}

  getHello(): string {
    return 'Vocabulary & Flashcards Knowledge Engine Running!';
  }

  async createLexicalItem(dto: CreateLexicalItemDto) {
    return this.lexicalService.createLexicalItem(dto);
  }

  async getLexicalItemById(id: string) {
    return this.lexicalService.getLexicalItemById(id);
  }

  async searchVocabulary(dto: SearchVocabularyDto, userId?: string) {
    return this.lexicalService.searchVocabulary(dto, userId);
  }

  async createIpaSymbol(dto: CreateIpaSymbolDto) {
    return this.lexicalService.createIpaSymbol(dto);
  }

  async getAllIpaSymbols(symbolType?: string) {
    return this.lexicalService.getAllIpaSymbols(symbolType);
  }

  async getIpaSymbolById(id: string) {
    return this.lexicalService.getIpaSymbolById(id);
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
