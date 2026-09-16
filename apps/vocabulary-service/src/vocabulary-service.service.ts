// Facade Service - điều phối vocabulary, grammar, flashcards và học tập

import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { LexicalService } from '@apps/vocabulary-service/src/services/lexical.service';
import { GrammarService } from '@apps/vocabulary-service/src/services/grammar.service';
import { FlashcardService } from '@apps/vocabulary-service/src/services/flashcard.service';
import { VocabStudyService } from '@apps/vocabulary-service/src/services/vocab-study.service';
import { IpaService } from '@apps/vocabulary-service/src/services/ipa.service';
import { UserVocabularyItemService } from '@apps/vocabulary-service/src/services/user-vocabulary-item.service';
import { Topic, TopicDocument } from '@apps/vocabulary-service/src/schemas/topic.schema';

@Injectable()
export class VocabularyServiceService {
  constructor(
    private readonly lexicalService: LexicalService,
    private readonly grammarService: GrammarService,
    private readonly flashcardService: FlashcardService,
    private readonly vocabStudyService: VocabStudyService,
    private readonly ipaService: IpaService,
    private readonly userVocabularyItemService: UserVocabularyItemService,
    @InjectModel(Topic.name) private readonly topicModel: Model<TopicDocument>,
  ) { }

  getHello(): string {
    return 'Vocabulary & Flashcards Knowledge Engine Running!';
  }

  // ==================== VOCABULARY ====================

  async createVocabulary(dto: any) {
    return this.lexicalService.create(dto);
  }

  async listVocabularies(dto: any) {
    return this.lexicalService.list(dto);
  }

  async getVocabularyById(id: string) {
    return this.lexicalService.findById(id);
  }

  async getVocabularyByWord(word: string) {
    return this.lexicalService.findByWord(word);
  }

  async updateVocabulary(id: string, dto: any) {
    return this.lexicalService.update(id, dto);
  }

  async deleteVocabulary(id: string) {
    return this.lexicalService.delete(id);
  }

  // ==================== LEGACY ALIASES (Controller compatibility) ====================

  // Legacy: createLexicalItem
  async createLexicalItem(dto: any) {
    return this.lexicalService.create(dto);
  }

  // Legacy: listLexicalItems
  async listLexicalItems(dto: any) {
    return this.lexicalService.list(dto);
  }

  // Legacy: getLexicalItemById
  async getLexicalItemById(id: string) {
    return this.lexicalService.findById(id);
  }

  // Legacy: updateLexicalItem
  async updateLexicalItem(id: string, dto: any) {
    return this.lexicalService.update(id, dto);
  }

  // Legacy: deleteLexicalItem
  async deleteLexicalItem(id: string) {
    return this.lexicalService.delete(id);
  }

  // Legacy: searchVocabulary
  async searchVocabulary(query: any, userId?: string) {
    const q = query.q || query.search;
    return this.lexicalService.list({ q, page: query.page, limit: query.limit });
  }

  // Legacy methods - return "Not implemented"
  async getRandomWords(dto: any) {
    return { error: 'Not implemented' };
  }

  async getLexicalItemsByCefrLevel(dto: any) {
    return { error: 'Not implemented' };
  }

  async getLexicalItemsByLexicalType(dto: any) {
    return { error: 'Not implemented' };
  }

  async listAllVocabularies(dto: any) {
    return { error: 'Not implemented' };
  }

  async getVocabulariesByLevel(level: string, page = 1, limit = 50) {
    return { error: 'Use listVocabularies with l param' };
  }

  async getVocabulariesByType(type: string, page = 1, limit = 50) {
    return { error: 'Use listVocabularies with t param' };
  }

  async getRandomVocabularies(count = 10, level?: string) {
    return { error: 'Not implemented' };
  }

  async vocabularyExists(word: string) {
    try {
      const vocab = await this.lexicalService.findByWord(word);
      return !!vocab;
    } catch {
      return false;
    }
  }

  async getVocabularyStats() {
    return { error: 'Not implemented' };
  }

  // ==================== MEANINGS ====================

  async addMeaning(vocabularyId: string, dto: any) {
    return this.lexicalService.addMeaning(vocabularyId, dto);
  }

  async addExample(vocabularyId: string, meaningIndex: number, dto: any) {
    return this.lexicalService.addExample(vocabularyId, meaningIndex, dto);
  }

  // Legacy: deprecated methods
  async addMeaningToLexicalItem(id: string, dto: any) {
    return { error: 'Deprecated - use updateVocabulary' };
  }

  async updateMeaning(meaningId: string, dto: any) {
    return { error: 'Deprecated - meanings are embedded' };
  }

  async deleteMeaning(meaningId: string) {
    return { error: 'Deprecated - meanings are embedded' };
  }

  async getMeaningById(meaningId: string) {
    return { error: 'Deprecated - fetch vocabulary and access meanings' };
  }

  async reorderMeanings(id: string, dto: any) {
    return { error: 'Deprecated - use updateVocabulary' };
  }

  async addExampleToMeaning(meaningId: string, dto: any) {
    return { error: 'Deprecated - examples are embedded' };
  }

  async updateExample(exampleId: string, dto: any) {
    return { error: 'Deprecated - examples are embedded' };
  }

  async deleteExample(exampleId: string) {
    return { error: 'Deprecated - examples are embedded' };
  }

  // ==================== GRAMMAR ====================

  async createGrammar(dto: any) {
    return this.grammarService.createGrammarPoint(dto);
  }

  async listGrammar(dto: any) {
    return this.grammarService.getAllGrammarPoints(dto.grammarType, dto.cefrLevel, dto.isFeatured);
  }

  async getGrammarById(id: string) {
    return this.grammarService.getGrammarPointById(id);
  }

  async updateGrammar(id: string, dto: any) {
    return { error: 'Not implemented' };
  }

  async deleteGrammar(id: string) {
    return { error: 'Not implemented' };
  }

  // ==================== FLASHCARDS ====================

  async createFlashcardDeck(dto: any, creatorId?: string) {
    return this.flashcardService.createFlashcardDeck(dto, creatorId);
  }

  async listFlashcardDecks(dto: any) {
    return this.flashcardService.getAllFlashcardDecks(dto.topicId, dto.cefrLevel);
  }

  async getFlashcardDeckById(id: string) {
    return this.flashcardService.getFlashcardDeckById(id);
  }

  async updateFlashcardDeck(id: string, dto: any) {
    return { error: 'Not implemented' };
  }

  async deleteFlashcardDeck(id: string) {
    return { error: 'Not implemented' };
  }

  async addFlashcardToDeck(deckId: string, dto: any) {
    return this.flashcardService.addCardToDeck(deckId, dto);
  }

  async studyFlashcardDeck(deckId: string, dto: any) {
    return { error: 'Use startReviewSession instead' };
  }

  async addCardToDeck(deckId: string, dto: any) {
    return this.flashcardService.addCardToDeck(deckId, dto);
  }

  // ==================== TOPICS ====================

  async createTopic(dto: any) {
    const topic = await this.topicModel.create({
      name_en: dto.name_en,
      name_vi: dto.name_vi,
      slug: dto.slug,
      description_en: dto.description_en,
      description_vi: dto.description_vi,
      cefr_level: dto.cefr_level || 'A1',
      icon_url: dto.icon_url,
      cover_image_url: dto.cover_image_url,
      is_featured: dto.is_featured || false,
      display_order: dto.display_order || 0,
      topic_type: dto.topic_type || 'VOCABULARY',
      parent_topic_id: dto.parent_topic_id,
    });

    return topic;
  }

  async getAllTopics(cefrLevel?: string) {
    const filter: any = { status: 'ACTIVE' };
    if (cefrLevel) {
      filter.cefr_level = cefrLevel;
    }

    const topics = await this.topicModel
      .find(filter)
      .sort({ display_order: 1, created_at: -1 })
      .exec();

    return topics.map(doc => ({
      _id: doc._id.toString(),
      name_en: doc.name_en,
      name_vi: doc.name_vi,
      slug: doc.slug,
      description_en: doc.description_en,
      description_vi: doc.description_vi,
      cefr_level: doc.cefr_level,
      icon_url: doc.icon_url,
      cover_image_url: doc.cover_image_url,
      is_featured: doc.is_featured,
      display_order: doc.display_order,
      lexical_count: doc.lexical_count || 0,
    }));
  }

  async getTopicById(id: string) {
    const topic = await this.topicModel.findById(id).exec();
    if (!topic) {
      throw new Error('Topic not found');
    }

    return {
      _id: topic._id.toString(),
      name_en: topic.name_en,
      name_vi: topic.name_vi,
      slug: topic.slug,
      description_en: topic.description_en,
      description_vi: topic.description_vi,
      cefr_level: topic.cefr_level,
      icon_url: topic.icon_url,
      cover_image_url: topic.cover_image_url,
      is_featured: topic.is_featured,
      display_order: topic.display_order,
      lexical_count: topic.lexical_count || 0,
    };
  }

  // ==================== IPA SYMBOLS ====================

  async listIpaSymbols(dto: any) {
    return this.ipaService.getAllIpaSymbols(dto.symbolType);
  }

  async getIpaSymbolById(id: string) {
    return this.ipaService.getIpaSymbolById(id);
  }

  async updateIpaSymbol(id: string, dto: any) {
    return this.ipaService.updateIpaSymbol(id, dto);
  }

  async getAllIpaSymbols(symbolType?: string) {
    return this.ipaService.getAllIpaSymbols(symbolType);
  }

  // ==================== PROGRESS ====================

  async getUserProgress(userId: string, dto: any) {
    return this.vocabStudyService.getUserVocabProgress(userId, dto?.status);
  }

  async updateUserProgress(userId: string, dto: any) {
    return { error: 'Not implemented' };
  }

  async getUserVocabProgress(userId: string, status?: string) {
    return this.vocabStudyService.getUserVocabProgress(userId, status);
  }

  async startReviewSession(userId: string, dto: any) {
    return this.vocabStudyService.startReviewSession(userId, dto);
  }

  async submitReviewSession(userId: string, sessionId: string, dto: any) {
    return this.vocabStudyService.submitReviewSession(userId, sessionId, dto);
  }

  async getAllFlashcardDecks(topicId?: string, cefrLevel?: string) {
    return this.flashcardService.getAllFlashcardDecks(topicId, cefrLevel);
  }

  async explorePublicDecks(search?: string, topicId?: string, cefrLevel?: string, sortBy?: string) {
    return { error: 'Not implemented' };
  }

  async rateFlashcardDeck(userId: string, deckId: string, rating: number, review?: string) {
    return { error: 'Not implemented' };
  }

  async forkFlashcardDeck(userId: string, deckId: string) {
    return { error: 'Not implemented' };
  }

  async enrollDeck(userId: string, deckId: string) {
    return this.flashcardService.enrollDeck(userId, deckId);
  }

  async getUserDeckEnrollments(userId: string) {
    return this.flashcardService.getUserDeckEnrollments(userId);
  }

  async getLearningSettings(userId: string) {
    return this.vocabStudyService.getLearningSettings(userId);
  }

  async updateLearningSettings(userId: string, dto: any) {
    return this.vocabStudyService.updateLearningSettings(userId, dto);
  }

  // ==================== LOOKUP (Autocomplete) ====================

  async lookup(query: string, limit: number = 8) {
    return this.lexicalService.lookup(query, limit);
  }

  // ==================== SEARCH HISTORY ====================

  async getSearchHistory(userId: string, limit: number = 10) {
    return this.lexicalService.getSearchHistory(userId, limit);
  }

  async saveSearchHistory(userId: string, dto: any) {
    return this.lexicalService.saveSearchHistory(userId, dto);
  }

  async deleteSearchHistory(userId: string, historyId: string) {
    return this.lexicalService.deleteSearchHistory(userId, historyId);
  }

  async clearSearchHistory(userId: string) {
    return this.lexicalService.clearSearchHistory(userId);
  }

  // ==================== SAVED VOCABULARY (Saved by Meaning) ====================

  async saveVocabulary(userId: string, lexicalItemId: string, meaningIndex: number) {
    return this.userVocabularyItemService.saveVocabulary(userId, lexicalItemId, meaningIndex);
  }

  async unsaveVocabulary(userId: string, lexicalItemId: string, meaningIndex: number) {
    return this.userVocabularyItemService.unsaveVocabulary(userId, lexicalItemId, meaningIndex);
  }

  async getSavedVocabulary(userId: string, page: number = 1, limit: number = 20) {
    return this.userVocabularyItemService.getSavedVocabulary(userId, page, limit);
  }

  async isVocabularySaved(userId: string, lexicalItemId: string, meaningIndex: number) {
    return this.userVocabularyItemService.isVocabularySaved(userId, lexicalItemId, meaningIndex);
  }

  async getSavedMeaningIndices(userId: string, lexicalItemId: string) {
    return this.userVocabularyItemService.getSavedMeaningIndices(userId, lexicalItemId);
  }
}
