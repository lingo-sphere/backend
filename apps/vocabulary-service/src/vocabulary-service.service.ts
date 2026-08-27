import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { OutboxService, RabbitMQService, ValidateObjectId } from '@libs/common/src';

import { LexicalItem, LexicalItemModel } from '@apps/vocabulary-service/src/schemas/lexical-item.schema';
import { Meaning, MeaningModel } from '@apps/vocabulary-service/src/schemas/meaning.schema';
import { ExampleSentence, ExampleSentenceModel } from '@apps/vocabulary-service/src/schemas/example-sentence.schema';
import { IpaSymbol, IpaSymbolModel } from '@apps/vocabulary-service/src/schemas/ipa-symbol.schema';
import { Topic, TopicModel } from '@apps/vocabulary-service/src/schemas/topic.schema';
import { LexicalItemTopic, LexicalItemTopicModel } from '@apps/vocabulary-service/src/schemas/lexical-item-topic.schema';
import { GrammarPoint, GrammarPointModel } from '@apps/vocabulary-service/src/schemas/grammar-point.schema';
import { GrammarExample, GrammarExampleModel } from '@apps/vocabulary-service/src/schemas/grammar-example.schema';
import { FlashcardDeck, FlashcardDeckModel } from '@apps/vocabulary-service/src/schemas/flashcard-deck.schema';
import { Flashcard, FlashcardModel } from '@apps/vocabulary-service/src/schemas/flashcard.schema';
import { FlashcardDeckEnrollment, FlashcardDeckEnrollmentModel } from '@apps/vocabulary-service/src/schemas/flashcard-deck-enrollment.schema';
import { UserVocabularyProgress, UserVocabularyProgressModel } from '@apps/vocabulary-service/src/schemas/user-vocabulary-progress.schema';
import { ReviewSession, ReviewSessionModel } from '@apps/vocabulary-service/src/schemas/review-session.schema';
import { ReviewSessionItem, ReviewSessionItemModel } from '@apps/vocabulary-service/src/schemas/review-session-item.schema';
import { LexicalItemRelation, LexicalItemRelationModel } from '@apps/vocabulary-service/src/schemas/lexical-item-relation.schema';
import { VocabularySearchHistory, VocabularySearchHistoryModel } from '@apps/vocabulary-service/src/schemas/vocabulary-search-history.schema';
import { UserLearningSetting, UserLearningSettingModel } from '@apps/vocabulary-service/src/schemas/user-learning-setting.schema';

import { CreateLexicalItemDto, SearchVocabularyDto } from '@apps/vocabulary-service/src/dto/lexical-item.dto';
import { CreateIpaSymbolDto } from '@apps/vocabulary-service/src/dto/ipa-symbol.dto';
import { CreateTopicDto } from '@apps/vocabulary-service/src/dto/topic.dto';
import { CreateGrammarPointDto } from '@apps/vocabulary-service/src/dto/grammar-point.dto';
import { AddFlashcardDto, CreateFlashcardDeckDto } from '@apps/vocabulary-service/src/dto/flashcard-deck.dto';
import { StartReviewSessionDto, SubmitReviewSessionDto } from '@apps/vocabulary-service/src/dto/review-session.dto';
import { UpdateLearningSettingsDto } from '@apps/vocabulary-service/src/dto/learning-settings.dto';

@Injectable()
export class VocabularyServiceService {
  private readonly logger = new Logger(VocabularyServiceService.name);

  constructor(
    @InjectModel(LexicalItem.name) private readonly lexicalModel: LexicalItemModel,
    @InjectModel(Meaning.name) private readonly meaningModel: MeaningModel,
    @InjectModel(ExampleSentence.name) private readonly exampleModel: ExampleSentenceModel,
    @InjectModel(IpaSymbol.name) private readonly ipaModel: IpaSymbolModel,
    @InjectModel(Topic.name) private readonly topicModel: TopicModel,
    @InjectModel(LexicalItemTopic.name) private readonly itemTopicModel: LexicalItemTopicModel,
    @InjectModel(GrammarPoint.name) private readonly grammarModel: GrammarPointModel,
    @InjectModel(GrammarExample.name) private readonly grammarExampleModel: GrammarExampleModel,
    @InjectModel(FlashcardDeck.name) private readonly deckModel: FlashcardDeckModel,
    @InjectModel(Flashcard.name) private readonly flashcardModel: FlashcardModel,
    @InjectModel(FlashcardDeckEnrollment.name) private readonly enrollmentModel: FlashcardDeckEnrollmentModel,
    @InjectModel(UserVocabularyProgress.name) private readonly progressModel: UserVocabularyProgressModel,
    @InjectModel(ReviewSession.name) private readonly sessionModel: ReviewSessionModel,
    @InjectModel(ReviewSessionItem.name) private readonly sessionItemModel: ReviewSessionItemModel,
    @InjectModel(LexicalItemRelation.name) private readonly relationModel: LexicalItemRelationModel,
    @InjectModel(VocabularySearchHistory.name) private readonly searchHistoryModel: VocabularySearchHistoryModel,
    @InjectModel(UserLearningSetting.name) private readonly settingModel: UserLearningSettingModel,
    private readonly rabbitMQService: RabbitMQService,
    private readonly outboxService: OutboxService,
  ) {}

  getHello(): string {
    return 'Vocabulary & Flashcards Knowledge Engine Running!';
  }

  async createLexicalItem(dto: CreateLexicalItemDto) {
    const { word, word_type, cefr_level, pronunciation_us, pronunciation_uk, audio_url_us, audio_url_uk, syllables, stress_pattern, meanings } = dto;
    const wordLowercase = word.toLowerCase().trim();
    const item = await this.lexicalModel.create({
      word,
      word_lowercase: wordLowercase,
      slug: wordLowercase.replace(/\s+/g, '-'),
      word_type,
      cefr_level: cefr_level || 'A1',
      pronunciation_us,
      pronunciation_uk,
      audio_url_us,
      audio_url_uk,
      syllables: syllables || 1,
      stress_pattern,
      is_active: true,
    });

    if (meanings && meanings.length > 0) {
      for (let i = 0; i < meanings.length; i++) {
        const m = meanings[i];
        await this.meaningModel.create({
          lexical_item_id: item._id,
          meaning_order: i + 1,
          part_of_speech: m.part_of_speech || word_type,
          definition_en: m.definition_en,
          definition_vi: m.definition_vi,
          short_meaning_vi: m.short_meaning_vi,
          examples: m.examples || [],
          synonyms: m.synonyms || [],
          antonyms: m.antonyms || [],
          collocations: m.collocations || [],
          is_primary: i === 0,
          status: 'ACTIVE',
        });
      }
    }

    return this.getLexicalItemById(item._id.toString());
  }

  @ValidateObjectId()
  async getLexicalItemById(id: string) {
    const item = await this.lexicalModel.findById(id).exec();
    if (!item) throw new NotFoundException(`Không tìm thấy từ vựng ${id}`);

    const meanings = await this.meaningModel.find({ lexical_item_id: id }).sort({ meaning_order: 1 }).exec();
    const examples = await this.exampleModel.find({ lexical_item_id: id }).exec();
    const relations = await this.relationModel.find({ lexical_item_id: id }).exec();

    return {
      ...item.toObject(),
      meanings,
      example_sentences: examples,
      relations,
    };
  }

  async searchVocabulary(dto: SearchVocabularyDto, userId?: string) {
    const { q, cefr_level } = dto;
    const filter: Record<string, unknown> = {
      is_active: true,
    };
    if (q && q.trim()) {
      const query = q.toLowerCase().trim();
      filter.word_lowercase = { $regex: query, $options: 'i' };
    }
    if (cefr_level && cefr_level !== 'ALL') {
      filter.cefr_level = cefr_level;
    }

    const items = await this.lexicalModel.find(filter).sort({ created_at: -1 }).limit(100).exec();

    if (userId && q) {
      await this.searchHistoryModel.create({
        user_id: userId,
        search_query: q,
        results_count: items.length,
      });
    }

    return items;
  }

  async createIpaSymbol(dto: CreateIpaSymbolDto) {
    const { symbol, symbol_type, description_en, description_vi, example_word, example_word_ipa, audio_url, example_audio_url } = dto;
    return this.ipaModel.create({
      symbol,
      symbol_type,
      description_en,
      description_vi,
      example_word,
      example_word_ipa,
      audio_url,
      example_audio_url,
      status: 'ACTIVE',
    });
  }

  async getAllIpaSymbols(symbolType?: string) {
    const filter: Record<string, unknown> = { status: 'ACTIVE' };
    if (symbolType) filter.symbol_type = symbolType;
    return this.ipaModel.find(filter).sort({ symbol_type: 1 }).exec();
  }

  @ValidateObjectId()
  async getIpaSymbolById(id: string) {
    const ipa = await this.ipaModel.findById(id).exec();
    if (!ipa) throw new NotFoundException(`Không tìm thấy ký hiệu IPA ${id}`);
    return ipa;
  }

  async createTopic(dto: CreateTopicDto) {
    const { name_en, name_vi, slug, description_en, description_vi, parent_topic_id, cefr_level, icon_url, cover_image_url } = dto;
    const cleanSlug = slug || name_en.toLowerCase().replace(/\s+/g, '-');
    return this.topicModel.create({
      name_en,
      name_vi,
      slug: cleanSlug,
      description_en,
      description_vi,
      parent_topic_id,
      cefr_level,
      icon_url,
      cover_image_url,
      status: 'ACTIVE',
    });
  }

  async getAllTopics(cefrLevel?: string) {
    const filter: Record<string, unknown> = { status: 'ACTIVE' };
    if (cefrLevel) filter.cefr_level = cefrLevel;
    return this.topicModel.find(filter).sort({ display_order: 1 }).exec();
  }

  @ValidateObjectId()
  async getTopicById(id: string) {
    const topic = await this.topicModel.findById(id).exec();
    if (!topic) throw new NotFoundException(`Không tìm thấy chủ đề ${id}`);

    const itemTopics = await this.itemTopicModel.find({ topic_id: id }).populate('lexical_item_id').exec();
    const decks = await this.deckModel.find({ topic_id: id, visibility: 'PUBLIC' }).exec();

    return {
      ...topic.toObject(),
      lexical_items: itemTopics.map((it) => it.lexical_item_id),
      flashcard_decks: decks,
    };
  }

  async createGrammarPoint(dto: CreateGrammarPointDto) {
    const { name_en, name_vi, slug, grammar_type, cefr_level, description_en, description_vi, rule_en, rule_vi, structure_form, usage_notes, common_mistakes } = dto;
    const cleanSlug = slug || name_en.toLowerCase().replace(/\s+/g, '-');
    return this.grammarModel.create({
      name_en,
      name_vi,
      slug: cleanSlug,
      grammar_type,
      cefr_level,
      description_en,
      description_vi,
      rule_en,
      rule_vi,
      structure_form,
      usage_notes,
      common_mistakes: common_mistakes || '',
      display_order: 0,
      is_featured: false,
      status: 'ACTIVE',
    });
  }

  async getAllGrammarPoints(grammarType?: string, cefrLevel?: string, isFeatured?: boolean) {
    const filter: Record<string, unknown> = { status: 'ACTIVE' };
    if (grammarType) filter.grammar_type = grammarType;
    if (cefrLevel) filter.cefr_level = cefrLevel;
    if (isFeatured !== undefined) filter.is_featured = isFeatured;
    return this.grammarModel.find(filter).sort({ display_order: 1 }).exec();
  }

  @ValidateObjectId()
  async getGrammarPointById(id: string) {
    const [point, examples] = await Promise.all([
      this.grammarModel.findById(id).exec(),
      this.grammarExampleModel.find({ grammar_point_id: id }).exec(),
    ]);
    if (!point) throw new NotFoundException(`Không tìm thấy chủ điểm ngữ pháp ${id}`);
    return { ...point.toObject(), grammar_examples: examples };
  }

  async getGrammarPointBySlug(slug: string) {
    const point = await this.grammarModel.findOne({ slug }).exec();
    if (!point) throw new NotFoundException(`Không tìm thấy chủ điểm ngữ pháp với slug ${slug}`);
    const examples = await this.grammarExampleModel.find({ grammar_point_id: point._id }).exec();
    return { ...point.toObject(), grammar_examples: examples };
  }

  async createFlashcardDeck(dto: CreateFlashcardDeckDto, creatorId?: string) {
    const { name, name_vi, description, description_vi, topic_id, cefr_level, tags, visibility } = dto;
    return this.deckModel.create({
      name,
      name_vi,
      description,
      description_vi,
      topic_id,
      cefr_level,
      tags: tags || [],
      visibility: visibility || 'PUBLIC',
      creator_id: creatorId,
      creator_type: creatorId ? 'USER' : 'SYSTEM',
    });
  }

  async getAllFlashcardDecks(topicId?: string, cefrLevel?: string) {
    const filter: Record<string, unknown> = { visibility: 'PUBLIC' };
    if (topicId) filter.topic_id = topicId;
    if (cefrLevel) filter.cefr_level = cefrLevel;
    return this.deckModel.find(filter).sort({ created_at: -1 }).exec();
  }

  @ValidateObjectId()
  async getFlashcardDeckById(id: string) {
    const [deck, cards] = await Promise.all([
      this.deckModel.findById(id).exec(),
      this.flashcardModel.find({ deck_id: id, status: 'ACTIVE' }).populate('lexical_item_id').sort({ order_index: 1 }).exec(),
    ]);
    if (!deck) throw new NotFoundException(`Không tìm thấy bộ thẻ ${id}`);
    return { ...deck.toObject(), cards };
  }

  @ValidateObjectId()
  async addCardToDeck(deckId: string, dto: AddFlashcardDto) {
    const { lexical_item_id, meaning_index, front_text, back_text, front_media_id, back_media_id, user_notes } = dto;
    const deck = await this.deckModel.findById(deckId);
    if (!deck) throw new NotFoundException('Không tìm thấy bộ thẻ');

    const card = await this.flashcardModel.create({
      deck_id: deckId,
      lexical_item_id,
      meaning_index,
      front_text,
      back_text,
      front_media_id,
      back_media_id,
      user_notes,
      order_index: deck.card_count + 1,
      status: 'ACTIVE',
    });

    await this.deckModel.findByIdAndUpdate(deckId, { $inc: { card_count: 1 } });
    return card;
  }

  @ValidateObjectId()
  async enrollDeck(userId: string, deckId: string) {
    const deck = await this.deckModel.findById(deckId);
    if (!deck) throw new NotFoundException('Không tìm thấy bộ thẻ');

    const enrollment = await this.enrollmentModel.findOneAndUpdate(
      { user_id: userId, deck_id: deckId },
      {
        $setOnInsert: {
          user_id: userId,
          deck_id: deckId,
          total_cards: deck.card_count,
          status: 'ACTIVE',
        },
      },
      { upsert: true, new: true },
    );

    await this.deckModel.findByIdAndUpdate(deckId, { $inc: { total_users: 1 } });
    return enrollment;
  }

  @ValidateObjectId()
  async getUserDeckEnrollments(userId: string) {
    return this.enrollmentModel.find({ user_id: userId, status: 'ACTIVE' }).populate('deck_id').exec();
  }

  async explorePublicDecks(search?: string, topicId?: string, cefrLevel?: string, sortBy: 'rating' | 'popular' | 'newest' = 'popular') {
    const filter: Record<string, unknown> = { visibility: 'PUBLIC' };
    if (topicId) filter.topic_id = topicId;
    if (cefrLevel) filter.cefr_level = cefrLevel;
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { name_vi: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
      ];
    }

    let sort: Record<string, 1 | -1> = { created_at: -1 };
    if (sortBy === 'rating') sort = { rating_average: -1, rating_count: -1 };
    if (sortBy === 'popular') sort = { total_users: -1, save_count: -1 };

    return this.deckModel.find(filter).sort(sort).exec();
  }

  @ValidateObjectId()
  async rateFlashcardDeck(userId: string, deckId: string, rating: number, review?: string) {
    const deck = await this.deckModel.findById(deckId);
    if (!deck) throw new NotFoundException('Không tìm thấy bộ thẻ');

    const validRating = Math.max(1, Math.min(5, Number(rating)));
    const currentTotal = deck.rating_average * deck.rating_count;
    const newCount = deck.rating_count + 1;
    const newAverage = Number(((currentTotal + validRating) / newCount).toFixed(1));

    deck.rating_average = newAverage;
    deck.rating_count = newCount;
    await deck.save();

    return {
      message: 'Đánh giá bộ thẻ thành công',
      deck_id: deckId,
      rating_average: deck.rating_average,
      rating_count: deck.rating_count,
    };
  }

  @ValidateObjectId()
  async forkFlashcardDeck(userId: string, deckId: string) {
    const sourceDeck = await this.deckModel.findById(deckId);
    if (!sourceDeck) throw new NotFoundException('Không tìm thấy bộ thẻ gốc');

    const sourceCards = await this.flashcardModel.find({ deck_id: deckId, status: 'ACTIVE' }).exec();

    const forkedDeck = await this.deckModel.create({
      name: `${sourceDeck.name} (Bản sao)`,
      name_vi: sourceDeck.name_vi ? `${sourceDeck.name_vi} (Bản sao)` : undefined,
      description: sourceDeck.description,
      creator_id: userId,
      creator_type: 'USER',
      topic_id: sourceDeck.topic_id,
      cefr_level: sourceDeck.cefr_level,
      tags: sourceDeck.tags,
      visibility: 'PRIVATE',
      card_count: sourceCards.length,
      rating_average: 5.0,
      rating_count: 0,
      total_users: 1,
    });

    for (const card of sourceCards) {
      await this.flashcardModel.create({
        deck_id: String(forkedDeck._id),
        lexical_item_id: card.lexical_item_id,
        meaning_index: card.meaning_index,
        front_text: card.front_text,
        back_text: card.back_text,
        front_media_id: card.front_media_id,
        back_media_id: card.back_media_id,
        user_notes: card.user_notes,
        order_index: card.order_index,
      });
    }

    await this.deckModel.findByIdAndUpdate(deckId, { $inc: { save_count: 1 } });
    await this.enrollDeck(userId, String(forkedDeck._id));

    return {
      message: 'Đã sao chép bộ thẻ về thư viện cá nhân thành công',
      forked_deck: forkedDeck,
    };
  }

  async startReviewSession(userId: string, dto: StartReviewSessionDto) {
    const { deck_id, session_mode, review_type } = dto;
    return this.sessionModel.create({
      user_id: userId,
      deck_id,
      session_mode,
      review_type: review_type || 'ALL',
      started_at: new Date(),
      status: 'IN_PROGRESS',
    });
  }

  @ValidateObjectId()
  async submitReviewSession(userId: string, sessionId: string, dto: SubmitReviewSessionDto) {
    const { items, duration_seconds } = dto;
    const session = await this.sessionModel.findById(sessionId);
    if (!session) throw new NotFoundException('Không tìm thấy phiên ôn tập');

    let correctCount = 0;
    const totalCards = items.length;

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.is_correct) correctCount++;

      await this.sessionItemModel.create({
        review_session_id: sessionId,
        lexical_item_id: item.lexical_item_id,
        card_id: item.card_id,
        question_order: i + 1,
        user_answer: item.user_answer,
        is_correct: item.is_correct,
        hints_used: item.hints_used || 0,
        time_spent_seconds: item.time_spent_seconds || 0,
      });

      await this.progressModel.findOneAndUpdate(
        { user_id: userId, lexical_item_id: item.lexical_item_id },
        {
          $inc: {
            total_reviews: 1,
            total_correct: item.is_correct ? 1 : 0,
            total_incorrect: item.is_correct ? 0 : 1,
          },
          $set: {
            status: item.is_correct ? 'LEARNING' : 'NEW',
            last_reviewed_at: new Date(),
          },
        },
        { upsert: true },
      );
    }

    const accuracy = totalCards > 0 ? (correctCount / totalCards) * 100 : 0;
    const endedAt = new Date();
    const totalDurationSeconds = duration_seconds || Math.round((endedAt.getTime() - session.started_at.getTime()) / 1000);

    const updatedSession = await this.sessionModel.findByIdAndUpdate(
      sessionId,
      {
        $set: {
          ended_at: endedAt,
          duration_seconds: totalDurationSeconds,
          total_cards: totalCards,
          cards_reviewed: totalCards,
          correct_count: correctCount,
          incorrect_count: totalCards - correctCount,
          accuracy_percent: accuracy,
          status: 'COMPLETED',
        },
      },
      { new: true },
    );

    if (session.deck_id) {
      await this.enrollmentModel.findOneAndUpdate(
        { user_id: userId, deck_id: session.deck_id },
        {
          $inc: { total_reviews: totalCards },
          $set: { last_review_at: new Date() },
        },
      );
    }

    const xpEarned = correctCount * 5;
    await this.outboxService.createEvent('user_queue', 'VOCABULARY_REVIEW_COMPLETED', {
      event: 'VOCABULARY_REVIEW_COMPLETED',
      user_id: userId,
      session_id: sessionId,
      xp_earned: xpEarned,
      vocab_reviewed: totalCards,
      duration_seconds: totalDurationSeconds,
      timestamp: new Date().toISOString(),
    });

    return updatedSession;
  }

  @ValidateObjectId()
  async getUserVocabProgress(userId: string, status?: string) {
    const filter: Record<string, unknown> = { user_id: userId };
    if (status) filter.status = status;
    return this.progressModel.find(filter).populate('lexical_item_id').exec();
  }

  @ValidateObjectId()
  async getLearningSettings(userId: string) {
    let settings = await this.settingModel.findOne({ user_id: userId });
    if (!settings) {
      settings = await this.settingModel.create({ user_id: userId });
    }
    return settings;
  }

  @ValidateObjectId()
  async updateLearningSettings(userId: string, dto: UpdateLearningSettingsDto) {
    const { daily_new_words_target, daily_review_target, audio_autoplay, preferred_accent, enable_spaced_repetition, show_ipa, show_example_sentence } = dto;
    return this.settingModel.findOneAndUpdate(
      { user_id: userId },
      {
        $set: {
          daily_new_words_target,
          daily_review_target,
          audio_autoplay,
          preferred_accent,
          enable_spaced_repetition,
          show_ipa,
          show_example_sentence,
        },
      },
      { new: true, upsert: true },
    );
  }
}
