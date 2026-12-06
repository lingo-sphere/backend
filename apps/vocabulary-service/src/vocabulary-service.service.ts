// Service điều phối từ vựng, ngữ pháp, flashcards và tiến độ học tập học viên.

import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectModel, InjectConnection } from '@nestjs/mongoose';
import { Model, Connection } from 'mongoose';
import { RedisService } from '@libs/common/src';
import { LexicalService } from '@apps/vocabulary-service/src/services/lexical.service';
import { GrammarService } from '@apps/vocabulary-service/src/services/grammar.service';
import { FlashcardService } from '@apps/vocabulary-service/src/services/flashcard.service';
import { VocabStudyService } from '@apps/vocabulary-service/src/services/vocab-study.service';
import { IpaService } from '@apps/vocabulary-service/src/services/ipa.service';
import { Topic, TopicDocument } from '@apps/vocabulary-service/src/schemas/topic.schema';
import { FlashcardDeck, FlashcardDeckDocument } from '@apps/vocabulary-service/src/schemas/flashcard-deck.schema';

@Injectable()
export class VocabularyServiceService {
  constructor(
    private readonly lexicalService: LexicalService,
    private readonly grammarService: GrammarService,
    private readonly flashcardService: FlashcardService,
    private readonly vocabStudyService: VocabStudyService,
    private readonly ipaService: IpaService,
    @InjectModel(Topic.name) private readonly topicModel: Model<TopicDocument>,
    @InjectModel(FlashcardDeck.name) private readonly deckModel: Model<FlashcardDeckDocument>,
    @InjectConnection() private readonly connection: Connection,
    @Optional() private readonly redisService?: RedisService,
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

  async contributeLexicalItem(dto: any) {
    return this.lexicalService.contribute(dto);
  }

  async listPendingContributions(dto: { q?: string; page?: number; limit?: number }) {
    return this.lexicalService.listPendingContributions(dto);
  }

  async approveContribution(id: string) {
    return this.lexicalService.approveContribution(id);
  }

  async rejectContribution(id: string) {
    return this.lexicalService.rejectContribution(id);
  }

  async bulkImportLexicalItems(items: any[]) {
    return this.lexicalService.bulkImport(items);
  }

  // Legacy: searchVocabulary
  async searchVocabulary(query: any, userId?: string) {
    const q = query.q || query.search;
    // Use 'summary' view to include w, wl, p, l, t, _id (not minimal)
    return this.lexicalService.list({ q, page: query.page, limit: query.limit, view: 'summary' });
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

  async createFlashcardDeck(dto: any, creatorId?: string, role?: string) {
    return this.flashcardService.createFlashcardDeck(dto, creatorId, role);
  }

  async getAdminFlashcardDecks(userId?: string, role?: string) {
    return this.flashcardService.getAdminFlashcardDecks(userId, role);
  }

  async listFlashcardDecks(dto: any) {
    return this.flashcardService.getAllFlashcardDecks(dto.topicId, dto.cefrLevel);
  }

  async getFlashcardDeckById(id: string, userId?: string, role?: string) {
    return this.flashcardService.getFlashcardDeckById(id, userId, role);
  }

  async updateFlashcardDeck(id: string, dto: any, userId?: string, role?: string) {
    return this.flashcardService.updateFlashcardDeck(id, dto, userId, role);
  }

  async getDeckSaversCount(id: string, userId?: string, role?: string) {
    return this.flashcardService.getDeckSaversCount(id, userId, role);
  }

  async deleteFlashcardDeck(id: string, userId?: string, role?: string) {
    return this.flashcardService.deleteFlashcardDeck(id, userId, role);
  }

  async unenrollDeck(userId: string, deckId: string) {
    return this.flashcardService.unenrollDeck(userId, deckId);
  }

  async addFlashcardToDeck(deckId: string, dto: any, userId?: string, role?: string) {
    return this.flashcardService.addCardToDeck(deckId, dto, userId, role);
  }

  async studyFlashcardDeck(deckId: string, dto: any) {
    return { error: 'Use startReviewSession instead' };
  }

  async addCardToDeck(deckId: string, dto: any, userId?: string, role?: string) {
    return this.flashcardService.addCardToDeck(deckId, dto, userId, role);
  }

  async removeCardFromDeck(deckId: string, cardId: string, userId?: string, role?: string) {
    return this.flashcardService.removeCardFromDeck(deckId, cardId, userId, role);
  }

  // ==================== TOPICS ====================

  async createTopic(dto: any) {
    const topic = await this.topicModel.create({
      name_en: dto.name_en,
      name_vi: dto.name_vi,
      slug: dto.slug || (dto.name_en || dto.name_vi).toLowerCase().trim().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, ''),
      description_en: dto.description_en,
      description_vi: dto.description_vi,
      cefr_level: dto.cefr_level || 'A1',
      icon_url: dto.icon_url,
      cover_image_url: dto.cover_image_url,
      is_featured: dto.is_featured || false,
      display_order: dto.display_order || 0,
      topic_type: dto.topic_type || 'VOCABULARY',
      parent_topic_id: dto.parent_topic_id,
      status: 'ACTIVE',
      isDeleted: false,
    });

    return topic;
  }

  async updateTopic(id: string, dto: any) {
    const updateData: any = {};
    if (dto.name_en !== undefined) updateData.name_en = dto.name_en;
    if (dto.name_vi !== undefined) updateData.name_vi = dto.name_vi;
    if (dto.slug !== undefined) updateData.slug = dto.slug;
    if (dto.description_en !== undefined) updateData.description_en = dto.description_en;
    if (dto.description_vi !== undefined) updateData.description_vi = dto.description_vi;
    if (dto.cefr_level !== undefined) updateData.cefr_level = dto.cefr_level;
    if (dto.icon_url !== undefined) updateData.icon_url = dto.icon_url;
    if (dto.cover_image_url !== undefined) updateData.cover_image_url = dto.cover_image_url;
    if (dto.is_featured !== undefined) updateData.is_featured = dto.is_featured;
    if (dto.display_order !== undefined) updateData.display_order = dto.display_order;
    if (dto.status !== undefined) updateData.status = dto.status;

    const topic = await this.topicModel.findByIdAndUpdate(id, updateData, { new: true }).exec();
    if (!topic) {
      throw new NotFoundException(`Không tìm thấy chủ đề ${id}`);
    }
    return topic;
  }

  async deleteTopic(id: string) {
    const topic = await this.topicModel.findByIdAndUpdate(id, {
      isDeleted: true,
      deletedAt: new Date(),
      status: 'INACTIVE',
    }, { new: true }).exec();

    if (!topic) {
      throw new NotFoundException(`Không tìm thấy chủ đề ${id}`);
    }
    return { success: true, message: `Đã xóa chủ đề ${topic.name_vi || topic.name_en}` };
  }

  async getAllTopics(cefrLevel?: string) {
    const filter: any = { status: 'ACTIVE', isDeleted: { $ne: true } };
    if (cefrLevel) {
      filter.cefr_level = cefrLevel;
    }

    const [topics, deckCounts] = await Promise.all([
      this.topicModel
        .find(filter)
        .sort({ display_order: 1, created_at: -1 })
        .exec(),
      this.deckModel.aggregate([
        { $match: { isDeleted: { $ne: true } } },
        { $group: { _id: '$topic_id', count: { $sum: 1 } } },
      ]),
    ]);

    const deckCountMap = new Map<string, number>();
    for (const dc of deckCounts) {
      if (dc._id) deckCountMap.set(dc._id.toString(), dc.count);
    }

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
      deck_count: deckCountMap.get(doc._id.toString()) || 0,
    }));
  }

  async getTopicById(id: string) {
    const topic = await this.topicModel.findById(id).exec();
    if (!topic || topic.isDeleted) {
      throw new NotFoundException(`Không tìm thấy chủ đề ${id}`);
    }

    const deckCount = await this.deckModel.countDocuments({
      topic_id: id,
      isDeleted: { $ne: true },
    });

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
      deck_count: deckCount,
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

  async getFreeDeckLimits() {
    return this.flashcardService.getFreeDeckLimits();
  }

  async explorePublicDecks(search?: string, topicId?: string, cefrLevel?: string, sortBy?: 'rating' | 'popular' | 'newest') {
    return this.flashcardService.explorePublicDecks(search, topicId, cefrLevel, sortBy);
  }

  async rateFlashcardDeck(userId: string, deckId: string, rating: number, review?: string, role?: string) {
    return this.flashcardService.rateFlashcardDeck(userId, deckId, rating, review, role);
  }

  async forkFlashcardDeck(userId: string, deckId: string, role?: string) {
    return this.flashcardService.forkFlashcardDeck(userId, deckId, role);
  }

  async enrollDeck(userId: string, deckId: string, role?: string) {
    return this.flashcardService.enrollDeck(userId, deckId, role);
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

  async getDailyProgress(userId: string) {
    return this.vocabStudyService.getDailyProgress(userId);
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

  async resetUserData(userId: string) {
    if (!userId) {
      return { success: false, message: 'Thiếu userId' };
    }

    let reviewSessionIds: unknown[] = [];
    try {
      const sessions = await this.connection
        .collection('review_sessions')
        .find({ user_id: userId }, { projection: { _id: 1 } })
        .toArray();
      reviewSessionIds = sessions.flatMap((s) => [s._id, String(s._id)]);
    } catch {
      reviewSessionIds = [];
    }

    const collections = [
      'flashcard_deck_enrollments',
      'review_sessions',
      'user_learning_settings',
      'user_vocabulary_items',
      'user_vocabulary_progress',
      'user_wrong_words',
      'vocabulary_daily_stats',
      'vocabulary_search_histories',
    ];

    const tasks: Array<Promise<unknown>> = collections.map(async (colName) => {
      try {
        const col = this.connection.collection(colName);
        return await col.deleteMany({ user_id: userId });
      } catch {
        return null;
      }
    });

    tasks.push(
      (async () => {
        try {
          const col = this.connection.collection('review_session_items');
          const filter =
            reviewSessionIds.length > 0
              ? {
                  $or: [
                    { review_session_id: { $in: reviewSessionIds } },
                    { user_id: userId },
                  ],
                }
              : { user_id: userId };
          return await col.deleteMany(filter);
        } catch {
          return null;
        }
      })(),
    );

    await Promise.all(tasks);

    if (this.redisService) {
      try {
        await this.redisService.delByPattern(`*vocab*${userId}*`);
      } catch {}
    }

    return { success: true, message: 'Đã xóa toàn bộ dữ liệu từ vựng của học viên thành công' };
  }
}
