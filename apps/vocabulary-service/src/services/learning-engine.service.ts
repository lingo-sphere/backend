import { readVocabularyMap } from './vocabulary-reader';
import { ClientSession, Types } from 'mongoose';
import { randomUUID, createHash } from 'crypto';
import { FlashcardService } from './flashcard.service';
import { requireLearner, escapeVocabularySearch } from './vocabulary-policy';
/**
 * @file learning-engine.service.ts
 * @description Trung tâm điều phối học tập thích ứng đa chế độ (Adaptive Learning Engine Orchestrator)
 */

import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
  HttpException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { OutboxService, RedisService } from '@libs/common/src';
import { DiscoveryClientService } from '@libs/config/src';
import {
  ReviewSession,
  ReviewSessionModel,
} from '../schemas/review-session.schema';
import {
  ReviewSessionItem,
  ReviewSessionItemModel,
} from '../schemas/review-session-item.schema';
import {
  UserVocabularyProgress,
  UserVocabularyProgressModel,
} from '../schemas/user-vocabulary-progress.schema';
import { Vocabulary, VocabularyModel } from '../schemas/vocabulary.schema';
import { Flashcard, FlashcardModel } from '../schemas/flashcard.schema';
import {
  FlashcardDeck,
  FlashcardDeckModel,
} from '../schemas/flashcard-deck.schema';
import {
  FlashcardDeckEnrollment,
  FlashcardDeckEnrollmentModel,
} from '../schemas/flashcard-deck-enrollment.schema';
import {
  LexicalItemTopic,
  LexicalItemTopicModel,
} from '../schemas/lexical-item-topic.schema';
import { AnswerEvaluatorService } from './answer-evaluator.service';
import { DistractorEngineService } from './distractor-engine.service';
import { SrsSchedulerService } from './srs-scheduler.service';
import { ScaffoldingSelectorService } from './scaffolding-selector.service';
import { UserWrongWordService } from './user-wrong-word.service';

export interface StartLearningSessionDto {
  source_type: 'DECK' | 'TOPIC' | 'WRONG_WORDS' | 'DUE_SRS' | 'SAVED';
  source_id?: string;
  session_mode?: string; // SMART_ADAPTIVE | FLASHCARD_ONLY | QUIZ_ONLY | TYPE_ONLY | LISTEN_ONLY | CONTEXT_ONLY
  session_type?: 'LEARN_NEW' | 'REVIEW';
  session_size?: number;
  session_key?: string;
}

export interface SubmitAnswerDto {
  lexical_item_id?: string;
  mode?: string;
  question_id?: string;
  request_key?: string;
  answer_raw: string;
  time_spent_seconds?: number;
}

@Injectable()
export class LearningEngineService {
  private readonly logger = new Logger(LearningEngineService.name);

  constructor(
    @InjectModel(ReviewSession.name)
    private readonly sessionModel: ReviewSessionModel,
    @InjectModel(ReviewSessionItem.name)
    private readonly sessionItemModel: ReviewSessionItemModel,
    @InjectModel(UserVocabularyProgress.name)
    private readonly progressModel: UserVocabularyProgressModel,
    @InjectModel(Vocabulary.name) private readonly vocabModel: VocabularyModel,
    @InjectModel(Flashcard.name)
    private readonly flashcardModel: FlashcardModel,
    @InjectModel(FlashcardDeck.name)
    private readonly deckModel: FlashcardDeckModel,
    @InjectModel(FlashcardDeckEnrollment.name)
    private readonly enrollmentModel: FlashcardDeckEnrollmentModel,
    @InjectModel(LexicalItemTopic.name)
    private readonly itemTopicModel: LexicalItemTopicModel,
    private readonly evaluator: AnswerEvaluatorService,
    private readonly distractorEngine: DistractorEngineService,
    private readonly srsScheduler: SrsSchedulerService,
    private readonly scaffoldingSelector: ScaffoldingSelectorService,
    private readonly wrongWordService: UserWrongWordService,
    private readonly outboxService: OutboxService,
    private readonly redisService: RedisService,
    private readonly discoveryClient: DiscoveryClientService,
    private readonly flashcards: FlashcardService,
  ) { }

  private indexes?: Promise<unknown>;
  private get db() {
    return this.sessionModel.db;
  }
  private sessions() {
    return this.db.collection<any>('review_sessions');
  }
  private id(id: string) {
    if (!/^[a-f\d]{24}$/i.test(id))
      throw new BadRequestException('Mã phiên không hợp lệ');
    return new Types.ObjectId(id);
  }
  private async ready() {
    this.indexes ??= Promise.all([
      this.sessions().createIndex(
        { user_id: 1, session_key: 1 },
        {
          unique: true,
          partialFilterExpression: { session_key: { $type: 'string' } },
        },
      ),
      this.db.collection('review_session_items').createIndex(
        { review_session_id: 1, question_id: 1 },
        {
          unique: true,
          partialFilterExpression: { question_id: { $type: 'string' } },
        },
      ),
    ]);
    await this.indexes;
  }
  private async atomic<T>(fn: (s: ClientSession) => Promise<T>): Promise<T> {
    const s = await this.db.startSession();
    let result: T;
    try {
      await s.withTransaction(async () => {
        result = await fn(s);
      });
      return result!;
    } catch (e: unknown) {
      if (
        (typeof e === 'object' && e !== null && 'code' in e && e.code === 20) ||
        (e instanceof Error &&
          /Transaction numbers|replica set/i.test(e.message))
      )
        throw new ServiceUnavailableException(
          'Luyện từ cần MongoDB replica set để lưu an toàn',
        );
      throw e;
    } finally {
      await s.endSession();
    }
  }
  private async own(
    userId: string,
    id: string,
    transaction?: ClientSession,
    role?: string,
  ) {
    requireLearner(userId);
    const row = await this.sessions().findOne(
      { _id: this.id(id), user_id: userId, isDeleted: { $ne: true } },
      { session: transaction },
    );
    if (!row) throw new NotFoundException('Không tìm thấy phiên học của bạn');
    if (!row.learning_state) {
      if (row.status !== 'COMPLETED')
        throw new ConflictException(
          'Phiên cũ không có đủ thông tin câu hỏi. Hãy bắt đầu phiên mới.',
        );
      row.learning_state = {
        version: 1,
        revision: 0,
        source_type: row.deck_id ? 'DECK' : 'DUE_SRS',
        source_id: row.deck_id ? String(row.deck_id) : undefined,
        items: [],
        records: [],
        active_seconds: row.duration_seconds || 0,
        summary: {
          session_id: id,
          session_type: row.session_type || 'REVIEW',
          total_words: row.cards_reviewed || 0,
          total_items: row.cards_reviewed || 0,
          correct_count: row.correct_count || 0,
          accuracy_percent: row.accuracy_percent ?? null,
          assessment_type: 'LEGACY',
          skill_breakdown: {
            meaning: null,
            spelling: null,
            listening: null,
            context: null,
          },
          weak_words: [],
          duration_seconds: row.duration_seconds || 0,
        },
      };
    }
    if (row.deck_id)
      await this.flashcards.assertAccess(String(row.deck_id), userId, role);
    return row;
  }
  private mode(mode: string) {
    if (
      ![
        'SMART_ADAPTIVE',
        'FLASHCARD_ONLY',
        'QUIZ_ONLY',
        'TYPE_ONLY',
        'LISTEN_ONLY',
        'CONTEXT_ONLY',
        'REVERSE',
        'FLASHCARD',
        'MULTIPLE_CHOICE',
        'TYPE_WORD',
        'LISTEN_TYPE',
        'CONTEXT',
      ].includes(mode)
    )
      throw new BadRequestException('Chế độ học không hợp lệ');
    return mode;
  }
  private progress(row: any) {
    const items = row.learning_state.items;
    const allAskedOnce = items.every((i: any) => i.asked > 0);
    const unresolved = items.filter((i: any) => !i.resolved);
    const isRelearning = allAskedOnce && unresolved.length > 0;
    const initialMistakes = items.filter((i: any) => i.first_attempt_correct === false).length;
    const recoveredCount = items.filter((i: any) => i.recovered).length;

    return {
      resolved: items.filter((i: any) => i.resolved).length,
      total: items.length,
      current_index: row.learning_state.current
        ? items.findIndex((i: any) => i.id === row.learning_state.current.item_id) +
        1
        : 1,
      is_relearning: isRelearning,
      is_recovery: isRelearning,
      unresolved_count: unresolved.length,
      recovery_total: initialMistakes,
      recovery_resolved: recoveredCount,
    };
  }
  private elapsed(row: any) {
    const state = row.learning_state;
    return Math.min(
      604800,
      (state.active_seconds || 0) +
      (state.running_since
        ? Math.min(
          90,
          Math.max(
            0,
            Math.floor(
              (Date.now() - new Date(state.running_since).getTime()) / 1000,
            ),
          ),
        )
        : 0),
    );
  }
  private view(row: any) {
    return {
      session_id: String(row._id),
      status: row.status,
      source_type: row.learning_state.source_type,
      source_id: row.learning_state.source_id,
      session_mode: row.session_mode,
      session_type: row.session_type,
      total_items: row.total_cards,
      revision: row.learning_state.revision,
      elapsed_seconds: this.elapsed(row),
      draft: row.learning_state.draft || {},
      question: row.learning_state.current?.response || null,
      feedback: row.learning_state.current?.feedback || null,
      summary: row.learning_state.summary || null,
    };
  }
  async startSession(
    userId: string,
    dto: StartLearningSessionDto,
    role?: string,
  ) {
    requireLearner(userId);
    await this.ready();
    if (
      !dto ||
      !['DECK', 'TOPIC', 'WRONG_WORDS', 'DUE_SRS', 'SAVED'].includes(dto.source_type)
    )
      throw new BadRequestException('Nguồn học không hợp lệ');
    const key = dto.session_key || randomUUID();
    if (!/^[\w-]{8,100}$/.test(key))
      throw new BadRequestException('Khóa phiên không hợp lệ');
    const hash = createHash('sha256')
      .update(
        JSON.stringify([
          dto.source_type,
          dto.source_id || null,
          dto.session_mode || 'SMART_ADAPTIVE',
          dto.session_type || null,
          dto.session_size || null,
        ]),
      )
      .digest('hex');
    const existing = await this.sessions().findOne({
      user_id: userId,
      session_key: key,
    });
    if (existing) {
      if (existing.learning_state?.hash !== hash)
        throw new ConflictException('Khóa phiên đã dùng');
      return this.view(
        await this.own(userId, String(existing._id), undefined, role),
      );
    }
    if (dto.source_type === 'DECK') {
      if (!dto.source_id) throw new BadRequestException('Thiếu bộ thẻ');
      await this.flashcards.assertAccess(dto.source_id, userId, role);
      await this.flashcards.assertCanSaveOrEnrollDeck(
        userId,
        dto.source_id,
        role,
      );
    }
    const settings = await this.db
      .collection('user_learning_settings')
      .findOne({ user_id: userId });
    const size = dto.session_size ?? settings?.cards_per_session ?? 20;
    if (!Number.isInteger(size) || size < 1 || size > 50)
      throw new BadRequestException('Số thẻ phiên phải từ 1 đến 50');
    const mode = this.mode(dto.session_mode || 'SMART_ADAPTIVE');
    if (dto.session_type && !['LEARN_NEW', 'REVIEW'].includes(dto.session_type))
      throw new BadRequestException('Loại phiên không hợp lệ');
    let sources: any[] = [];
    if (dto.source_type === 'DECK')
      sources = await this.flashcardModel
        .find({ deck_id: dto.source_id, status: 'ACTIVE' })
        .sort({ order_index: 1, _id: 1 })
        .lean();
    else if (dto.source_type === 'TOPIC')
      sources = (
        await this.itemTopicModel
          .find({ topic_id: this.id(dto.source_id || '') })
          .lean()
      ).map((v) => ({
        lexical_item_id: String(v.lexical_item_id),
        meaning_index: 0,
      }));
    else if (dto.source_type === 'SAVED')
      sources = await this.db
        .collection('user_vocabulary_items')
        .find({ user_id: userId, isDeleted: { $ne: true } })
        .sort({ updated_at: -1, created_at: -1 })
        .limit(Math.min(size, Number(settings?.daily_review_limit) || 100))
        .toArray();
    else {
      const collection =
        dto.source_type === 'WRONG_WORDS'
          ? 'user_wrong_words'
          : 'user_vocabulary_progress';
      const filter =
        dto.source_type === 'WRONG_WORDS'
          ? { status: 'ACTIVE' }
          : { due_at: { $lte: new Date() } };
      const limit = Math.min(size, Number(settings?.daily_review_limit) || 100);
      const rawFocusId =
        dto.source_type === 'WRONG_WORDS' && typeof dto.source_id === 'string'
          ? dto.source_id.trim()
          : '';
      const focusWordId =
        rawFocusId && rawFocusId !== 'wrong-words' && rawFocusId !== 'due-srs'
          ? rawFocusId
          : null;
      sources = await this.db
        .collection(collection)
        .find({ user_id: userId, isDeleted: { $ne: true }, ...filter })
        .sort(
          dto.source_type === 'WRONG_WORDS'
            ? { wrong_count: -1, last_wrong_at: 1 }
            : { due_at: 1 },
        )
        .limit(limit)
        .toArray();
      if (focusWordId) {
        const existingIdx = sources.findIndex(
          (row) => String(row.lexical_item_id || '') === focusWordId,
        );
        if (existingIdx > 0) {
          const [focused] = sources.splice(existingIdx, 1);
          sources.unshift(focused);
        } else if (existingIdx === -1) {
          const focusedDoc = await this.db.collection(collection).findOne({
            user_id: userId,
            isDeleted: { $ne: true },
            ...filter,
            lexical_item_id: focusWordId,
          });
          if (focusedDoc) {
            sources = [focusedDoc, ...sources.slice(0, Math.max(0, limit - 1))];
          }
        }
      }
    }
    const memories = await this.db
      .collection('user_vocabulary_progress')
      .find({ user_id: userId, isDeleted: { $ne: true } })
      .toArray();
    // Preserve the first matching progress row, as Array.find did previously.
    const memoryByKey = new Map<string, any>();
    for (const memory of memories) {
      if (typeof memory.lexical_item_id !== 'string' || typeof (memory.meaning_index || 0) !== 'number') continue;
      const key = `${memory.lexical_item_id}:${memory.meaning_index || 0}`;
      if (!memoryByKey.has(key)) memoryByKey.set(key, memory);
    }
    const sourceKeys = new Set<string>();
    const dictionaryIds = sources.flatMap((card) => {
      const meaningIndex = card.meaning_index ?? 0;
      if (!Number.isInteger(meaningIndex) || meaningIndex < 0) return [];
      const id = card.lexical_item_id ? String(card.lexical_item_id) : `card:${card._id}`;
      const key = `${id}:${meaningIndex}`;
      if (sourceKeys.has(key)) return [];
      sourceKeys.add(key);
      return id.startsWith('card:') && card.custom_snapshot ? [] : [id];
    });
    // Bound each $in query for large decks while keeping legacy ID collision checks.
    const uniqueDictionaryIds = [...new Set(dictionaryIds)];
    const wordsById = new Map<string, any>();
    for (let offset = 0; offset < uniqueDictionaryIds.length; offset += 500) {
      const batch = await readVocabularyMap(this.db, uniqueDictionaryIds.slice(offset, offset + 500));
      for (const [id, word] of batch) wordsById.set(id, word);
    }
    const candidates: any[] = [],
      seen = new Set<string>();
    for (const card of sources) {
      const lexicalId = card.lexical_item_id
        ? String(card.lexical_item_id)
        : `card:${card._id}`;
      const meaningIndex = card.meaning_index ?? 0,
        memoryKey = `${lexicalId}:${meaningIndex}`;
      if (
        !Number.isInteger(meaningIndex) ||
        meaningIndex < 0 ||
        seen.has(memoryKey)
      )
        continue;
      seen.add(memoryKey);
      let word: any =
        lexicalId.startsWith('card:') && card.custom_snapshot
          ? card.custom_snapshot
          : wordsById.get(lexicalId);
      if (!word && lexicalId.startsWith('card:') && card.front_text)
        word = {
          _id: lexicalId,
          w: card.front_text,
          p: '',
          us: card.audio_url || '',
          uk: card.audio_url || '',
          m: [{ d: card.back_text || '', p: 'noun', ex: [] }],
        };
      if (!word?.m?.[meaningIndex]) continue;
      const memory = memoryByKey.get(memoryKey);
      candidates.push({
        id: randomUUID(),
        lexical_item_id: lexicalId,
        meaning_index: meaningIndex,
        card_id: card.deck_id ? String(card._id) : null,
        word: { ...word, _id: lexicalId, m: [word.m[meaningIndex]] },
        memory: memory || null,
        asked: 0,
        incorrect: 0,
        resolved: false,
        correct_streak: 0,
        first_attempt_correct: null,
        recovered: false,
      });
    }
    const sessionType =
      dto.session_type ||
      (['DECK', 'TOPIC'].includes(dto.source_type) ? 'LEARN_NEW' : 'REVIEW');
    if (sessionType === 'LEARN_NEW')
      candidates.sort(
        (a, b) =>
          Number(Boolean(a.memory?.total_reviews)) -
          Number(Boolean(b.memory?.total_reviews)) ||
          (a.memory?.total_reviews || 0) - (b.memory?.total_reviews || 0),
      );
    else
      candidates.sort(
        (a, b) =>
          new Date(a.memory?.due_at || 0).getTime() -
          new Date(b.memory?.due_at || 0).getTime(),
      );
    const items = candidates.slice(0, size);
    if (!items.length)
      throw new BadRequestException(
        'Không có thẻ hợp lệ cần học/ôn từ nguồn này',
      );
    const row: any = {
      _id: new Types.ObjectId(),
      user_id: userId,
      session_key: key,
      session_mode: mode,
      session_type: sessionType,
      deck_id:
        dto.source_type === 'DECK'
          ? new Types.ObjectId(dto.source_id)
          : undefined,
      topic_id:
        dto.source_type === 'TOPIC'
          ? new Types.ObjectId(dto.source_id)
          : undefined,
      total_cards: items.length,
      source_lexical_items: items.map((i) => i.lexical_item_id),
      queue_items: [],
      status: 'IN_PROGRESS',
      started_at: new Date(),
      created_at: new Date(),
      isDeleted: false,
      learning_state: {
        version: 2,
        hash,
        source_type: dto.source_type,
        source_id: dto.source_id,
        revision: 0,
        items,
        current: null,
        records: [],
        active_seconds: 0,
        running_since: new Date(),
        draft: {},
      },
    };
    try {
      await this.atomic(async (transaction) => {
        await this.sessions().insertOne(row, { session: transaction });
        if (row.deck_id) {
          await this.db.collection('flashcard_deck_enrollments').updateOne(
            { user_id: userId, deck_id: row.deck_id },
            {
              $set: { status: 'ACTIVE', total_cards: candidates.length },
              $setOnInsert: {
                enrolled_at: new Date(),
                progress_percent: 0,
                total_reviews: 0,
              },
            },
            { upsert: true, session: transaction },
          );
          const count = await this.db
            .collection('flashcard_deck_enrollments')
            .countDocuments(
              { deck_id: row.deck_id, status: 'ACTIVE' },
              { session: transaction },
            );
          await this.db
            .collection('flashcard_decks')
            .updateOne(
              { _id: row.deck_id },
              { $set: { total_users: count } },
              { session: transaction },
            );
        }
      });
    } catch (e: unknown) {
      if (
        typeof e === 'object' &&
        e !== null &&
        'code' in e &&
        e.code === 11000
      ) {
        const duplicate = await this.sessions().findOne({
          user_id: userId,
          session_key: key,
        });
        if (duplicate?.learning_state.hash === hash)
          return this.view(duplicate);
      }
      throw e;
    }
    return this.view(row);
  }
  private async issue(row: any, item: any) {
    const isRelearning = row.learning_state.items.every((i: any) => i.asked > 0);
    const queueStage = isRelearning ? 'RECOVERY' : (item.memory ? 'REVIEW' : 'NEW');
    let mode = this.scaffoldingSelector.selectExerciseMode(
      item.memory,
      row.session_mode,
      queueStage,
      item.correct_streak,
      item.incorrect,
      row.session_type,
    );
    const word = item.word,
      meaning = word.m[0],
      questionId = randomUUID();
    let fallback: string | undefined;
    if (mode === 'LISTEN_TYPE' && !(word.us || word.uk)) {
      mode = 'MULTIPLE_CHOICE';
      fallback = 'Chưa có audio cho thẻ này; chuyển sang trắc nghiệm.';
    }
    let context: string | undefined;
    if (mode === 'CONTEXT') {
      const example = meaning.ex?.[0]?.e;
      context = example?.replace(
        new RegExp(
          `\\b${escapeVocabularySearch(word.w)}(?:ed|d|ing|s|es)?\\b`,
          'gi',
        ),
        '[___]',
      );
      if (!context?.includes('[___]')) {
        mode = 'MULTIPLE_CHOICE';
        fallback = 'Chưa có ví dụ phù hợp; chuyển sang trắc nghiệm.';
      }
    }
    let options: any[] | undefined, correctOption: string | undefined;
    if (mode === 'MULTIPLE_CHOICE' || mode === 'REVERSE') {
      const choices = await this.distractorEngine.generateOptions(
        word,
        0,
        mode === 'REVERSE',
        row.deck_id ? String(row.deck_id) : undefined,
      );
      options = choices.map((c) => {
        const id = randomUUID();
        if (c.id === item.lexical_item_id) correctOption = id;
        return { id, text: c.text };
      });
      if (!correctOption || options.length < 2) {
        mode = 'FLASHCARD';
        options = undefined;
        fallback =
          'Chưa đủ lựa chọn cho trắc nghiệm; chuyển sang thẻ tự đánh giá.';
      }
    }
    const prompt = {
      word: ['FLASHCARD', 'MULTIPLE_CHOICE'].includes(mode)
        ? word.w
        : undefined,
      meaning_vi: ['FLASHCARD', 'TYPE_WORD', 'REVERSE'].includes(mode)
        ? meaning.d
        : undefined,
      part_of_speech: meaning.p,
      ipa: ['FLASHCARD', 'MULTIPLE_CHOICE'].includes(mode) ? word.p : undefined,
      audio_url: word.us || word.uk || '',
      audio_url_us: word.us || '',
      audio_url_uk: word.uk || '',
      examples: mode === 'FLASHCARD' ? meaning.ex || [] : undefined,
      first_letter_hint: mode === 'TYPE_WORD' ? word.w[0] : undefined,
      word_length: ['TYPE_WORD', 'LISTEN_TYPE'].includes(mode)
        ? word.w.length
        : undefined,
      context_sentence_en: mode === 'CONTEXT' ? context : undefined,
      context_sentence_vi: mode === 'CONTEXT' ? meaning.ex?.[0]?.v : undefined,
    };
    const response = JSON.parse(
      JSON.stringify({
        is_completed: false,
        session_id: String(row._id),
        question_id: questionId,
        queue_item_id: item.id,
        lexical_item_id: item.lexical_item_id,
        meaning_index: item.meaning_index,
        mode,
        prompt,
        options,
        notice: fallback,
        progress: this.progress(row),
        revision: row.learning_state.revision + 1,
      }),
    );
    return {
      id: questionId,
      item_id: item.id,
      mode,
      correct_option: correctOption,
      response,
      issued_at: new Date(),
      feedback: null,
    };
  }
  async getSession(userId: string, id: string, role?: string) {
    return this.view(await this.own(userId, id, undefined, role));
  }
  async listSessions(userId: string, page = 1) {
    requireLearner(userId);
    const current = Math.max(1, Math.min(10000, Math.floor(Number(page) || 1)));
    const filter = {
      user_id: userId,
      'learning_state.version': 2,
      status: { $in: ['IN_PROGRESS', 'PAUSED'] },
      isDeleted: { $ne: true },
    };
    const [rows, total] = await Promise.all([
      this.sessions()
        .find(filter)
        .sort({ created_at: -1, _id: -1 })
        .skip((current - 1) * 10)
        .limit(10)
        .toArray(),
      this.sessions().countDocuments(filter),
    ]);
    const visible = [];
    for (const row of rows) {
      try {
        const deck = row.deck_id
          ? await this.flashcards.assertAccess(String(row.deck_id), userId)
          : null;
        visible.push({
          title: deck?.name,
          session_id: String(row._id),
          source_type: row.learning_state.source_type,
          source_id: row.learning_state.source_id,
          status: row.status,
          total_items: row.total_cards,
          resolved: this.progress(row).resolved,
          created_at: row.created_at,
        });
      } catch (error: unknown) {
        if (!(error instanceof HttpException) || error.getStatus() !== 404)
          throw error;
      }
    }
    return { items: visible, total, page: current, limit: 10 };
  }
  async getNextQuestion(
    userId: string,
    sessionId: string,
    overrideMode?: string,
    targetItemId?: string,
    role?: string,
  ) {
    if (overrideMode) this.mode(overrideMode);
    return this.atomic(async (transaction) => {
      const row = await this.own(userId, sessionId, transaction, role),
        state = row.learning_state;
      if (row.status === 'COMPLETED')
        return { is_completed: true, summary: state.summary };
      if (row.status === 'PAUSED') {
        state.running_since = new Date();
        row.status = 'IN_PROGRESS';
      }
      const changeMode = overrideMode && overrideMode !== row.session_mode;
      if (changeMode) row.session_mode = overrideMode;
      if (
        targetItemId &&
        state.current &&
        targetItemId !== state.current.item_id &&
        targetItemId !==
        state.items.find((i) => i.id === state.current.item_id)
          ?.lexical_item_id
      )
        throw new ConflictException('Lượt hỏi đã thay đổi');
      if (state.current && !state.current.feedback && !changeMode) {
        await this.sessions().updateOne(
          { _id: row._id },
          { $set: { learning_state: state, status: row.status } },
          { session: transaction },
        );
        return { ...state.current.response, revision: state.revision };
      }
      let item =
        changeMode && state.current && !state.current.feedback
          ? state.items.find((i) => i.id === state.current.item_id)
          : null;

      item ||= state.items
        .filter((i) => !i.resolved)
        .sort((a, b) => a.asked - b.asked)[0];
      if (!item) return { is_completed: true };
      state.current = await this.issue(row, item);
      item.asked++;
      state.revision++;
      state.draft = {};
      state.current.response.progress = this.progress(row);
      state.current.response.revision = state.revision;
      await this.sessions().updateOne(
        { _id: row._id },
        {
          $set: {
            learning_state: state,
            session_mode: row.session_mode,
            status: row.status,
          },
        },
        { session: transaction },
      );
      return state.current.response;
    });
  }
  async saveSession(userId: string, id: string, input: any, role?: string) {
    if (
      !input ||
      !['SAVE', 'PAUSE', 'RESUME'].includes(input.action || 'SAVE') ||
      !Number.isInteger(input.expected_revision)
    )
      throw new BadRequestException('Trạng thái lưu không hợp lệ');
    return this.atomic(async (transaction) => {
      const row = await this.own(userId, id, transaction, role),
        state = row.learning_state;
      if (row.status === 'COMPLETED')
        throw new ConflictException('Phiên đã hoàn tất');
      const draft = input.draft || {};
      if (
        typeof draft !== 'object' ||
        Array.isArray(draft) ||
        (draft.input !== undefined &&
          (typeof draft.input !== 'string' || draft.input.length > 10000)) ||
        (draft.question_id && draft.question_id !== state.current?.id)
      )
        throw new ConflictException('Bản nháp không thuộc lượt hiện tại');
      if (state.revision !== input.expected_revision) {
        if (
          JSON.stringify(state.draft) === JSON.stringify(draft) &&
          ((input.action === 'PAUSE' && row.status === 'PAUSED') ||
            input.action === 'SAVE')
        )
          return { revision: state.revision };
        throw new ConflictException(
          'Phiên đã đổi. Hãy tải lại để tránh ghi đè.',
        );
      }
      state.active_seconds = this.elapsed(row);
      const status =
        input.action === 'PAUSE'
          ? 'PAUSED'
          : input.action === 'RESUME'
            ? 'IN_PROGRESS'
            : row.status;
      state.running_since = status === 'PAUSED' ? null : new Date();
      state.draft = draft;
      state.revision++;
      await this.sessions().updateOne(
        { _id: row._id },
        { $set: { learning_state: state, status } },
        { session: transaction },
      );
      return {
        revision: state.revision,
        elapsed_seconds: state.active_seconds,
      };
    });
  }
  async submitAnswer(
    userId: string,
    sessionId: string,
    dto: SubmitAnswerDto,
    role?: string,
  ) {
    if (
      !dto ||
      typeof dto.question_id !== 'string' ||
      !/^[\w-]{8,100}$/.test(dto.request_key || '') ||
      typeof dto.answer_raw !== 'string' ||
      !dto.answer_raw.trim() ||
      dto.answer_raw.length > 10000
    )
      throw new BadRequestException(
        'Cần mã lượt hỏi, khóa gửi và đáp án hợp lệ. Hãy cập nhật ứng dụng nếu đang dùng phiên cũ.',
      );
    return this.atomic(async (transaction) => {
      const row = await this.own(userId, sessionId, transaction, role),
        state = row.learning_state;
      const old = state.records.find(
        (r) =>
          r.question_id === dto.question_id ||
          r.request_key === dto.request_key,
      );
      if (old) {
        if (
          old.question_id !== dto.question_id ||
          old.request_key !== dto.request_key ||
          old.answer_raw !== dto.answer_raw
        )
          throw new ConflictException('Lượt này đã chấm với nội dung khác');
        return old.feedback;
      }
      if (
        row.status !== 'IN_PROGRESS' ||
        !state.current ||
        state.current.id !== dto.question_id ||
        state.current.feedback
      )
        throw new ConflictException('Lượt hỏi không còn nhận câu trả lời');
      const q = state.current,
        item = state.items.find((i) => i.id === q.item_id),
        word = item.word,
        meaning = word.m[0],
        raw = dto.answer_raw.trim();
      if (
        (dto.lexical_item_id && dto.lexical_item_id !== item.lexical_item_id) ||
        (dto.mode && dto.mode !== q.mode)
      )
        throw new BadRequestException('Từ hoặc dạng bài không thuộc lượt hỏi');
      let evaluation: any;
      if (q.mode === 'FLASHCARD') {
        const grade = { again: 1, hard: 2, good: 3, easy: 4, master: 5 }[
          raw.toLowerCase()
        ];
        if (!grade)
          throw new BadRequestException('Mức tự đánh giá không hợp lệ');
        evaluation = {
          is_correct: grade > 1,
          is_near_correct: false,
          result: grade > 1 ? 'CORRECT' : 'INCORRECT',
          srs_grade: grade,
          mistake_type: grade > 1 ? 'NONE' : 'MEANING',
          edit_distance: 0,
        };
      } else if (['MULTIPLE_CHOICE', 'REVERSE'].includes(q.mode)) {
        if (!q.response.options.some((o) => o.id === raw))
          throw new BadRequestException('Lựa chọn không thuộc lượt hỏi');
        const correct = raw === q.correct_option;
        evaluation = {
          is_correct: correct,
          is_near_correct: false,
          result: correct ? 'CORRECT' : 'INCORRECT',
          srs_grade: correct ? 3 : 1,
          mistake_type: correct ? 'NONE' : 'MEANING',
          edit_distance: 0,
        };
      } else
        evaluation = this.evaluator.evaluate(
          raw,
          word.w,
          meaning.syn || [],
          q.mode,
        );
      const activeSeconds = this.elapsed(row),
        time = Math.max(0, activeSeconds - (state.accounted_seconds || 0));
      state.accounted_seconds = activeSeconds;
      item.resolved = evaluation.is_correct;
      item.correct_streak = evaluation.is_correct ? item.correct_streak + 1 : 0;
      if (!evaluation.is_correct) item.incorrect++;
      if (item.first_attempt_correct === null || item.first_attempt_correct === undefined) {
        item.first_attempt_correct = evaluation.is_correct;
      }
      if (!item.first_attempt_correct && evaluation.is_correct) {
        item.recovered = true;
      }
      const memoryKey = {
        user_id: userId,
        lexical_item_id: item.lexical_item_id,
        meaning_index: item.meaning_index,
      },
        memoryCollection = this.db.collection<any>('user_vocabulary_progress');
      const memory = await memoryCollection.findOne(memoryKey, {
        session: transaction,
      });
      const srs = this.srsScheduler.calculateNextReview({
        grade: evaluation.srs_grade,
        repetitions: memory?.repetitions || 0,
        interval_days: memory?.interval_days || 0,
        ease_factor: memory?.ease_factor || 2.5,
        lapses: memory?.lapses || 0,
        evidence_weight: this.srsScheduler.getCognitiveWeight(q.mode),
      });
      const existingTags: string[] = Array.isArray(memory?.weakness_tags)
        ? memory.weakness_tags.map((t: unknown) => String(t))
        : [];
      const nextTagSet = new Set<string>(existingTags);
      if (!evaluation.is_correct) {
        if (evaluation.mistake_type === 'SPELLING' || q.mode === 'TYPE_WORD') {
          nextTagSet.add('SPELLING');
        } else if (evaluation.mistake_type === 'HEARING' || q.mode === 'LISTEN_TYPE') {
          nextTagSet.add('LISTENING');
        } else if (evaluation.mistake_type === 'GRAMMAR' || q.mode === 'CONTEXT') {
          nextTagSet.add('CONTEXT');
        } else {
          nextTagSet.add('MEANING');
        }
      } else if (q.mode !== 'FLASHCARD') {
        if (q.mode === 'TYPE_WORD') nextTagSet.delete('SPELLING');
        if (q.mode === 'LISTEN_TYPE') {
          nextTagSet.delete('LISTENING');
          nextTagSet.delete('HEARING');
        }
        if (q.mode === 'CONTEXT') nextTagSet.delete('CONTEXT');
        if (q.mode === 'MULTIPLE_CHOICE' || q.mode === 'REVERSE') {
          nextTagSet.delete('MEANING');
        }
      }
      const computedStability =
        srs.interval_days > 0
          ? Math.max(0.5, Math.round(srs.interval_days * ((srs.ease_factor || 2.5) / 2.5) * 10) / 10)
          : 0.5;
      await memoryCollection.updateOne(
        memoryKey,
        {
          $set: {
            ...srs,
            stability: computedStability,
            weakness_tags: Array.from(nextTagSet).slice(0, 6),
            isDeleted: false,
            last_reviewed_at: new Date(),
            mastered_at:
              srs.status === 'MASTERED'
                ? memory?.mastered_at || new Date()
                : null,
            accuracy_percent:
              (memory?.total_quiz_attempts || 0) +
                (q.mode === 'FLASHCARD' ? 0 : 1)
                ? Math.round(
                  (((memory?.total_quiz_correct || 0) +
                    (q.mode !== 'FLASHCARD' && evaluation.is_correct
                      ? 1
                      : 0)) /
                    ((memory?.total_quiz_attempts || 0) +
                      (q.mode === 'FLASHCARD' ? 0 : 1))) *
                  100,
                )
                : null,
            last_mistake_type: evaluation.mistake_type,
            custom_snapshot: item.lexical_item_id.startsWith('card:')
              ? word
              : null,
            updated_at: new Date(),
          },
          $inc: {
            total_quiz_attempts: q.mode === 'FLASHCARD' ? 0 : 1,
            total_quiz_correct:
              q.mode !== 'FLASHCARD' && evaluation.is_correct ? 1 : 0,
            total_self_ratings: q.mode === 'FLASHCARD' ? 1 : 0,
            total_reviews: 1,
            total_correct: evaluation.is_correct ? 1 : 0,
            total_incorrect: evaluation.is_correct ? 0 : 1,
          },
          $setOnInsert: { created_at: new Date() },
        },
        { upsert: true, session: transaction },
      );
      item.memory = {
        ...(memory || {}),
        ...srs,
        total_reviews: (memory?.total_reviews || 0) + 1,
      };
      const wrongCollection = this.db.collection<any>('user_wrong_words'),
        wrong = await wrongCollection.findOne(memoryKey, {
          session: transaction,
        });
      if (!evaluation.is_correct) {
        if (
          !wrong &&
          (await wrongCollection.countDocuments(
            { user_id: userId, isDeleted: { $ne: true } },
            { session: transaction },
          )) >= 100
        ) {
          const victim = await wrongCollection
            .find(
              { user_id: userId, isDeleted: { $ne: true } },
              { session: transaction },
            )
            .sort({ status: -1, last_wrong_at: 1 })
            .limit(1)
            .next();
          if (victim)
            await wrongCollection.deleteOne(
              { _id: victim._id },
              { session: transaction },
            );
        }
        await wrongCollection.updateOne(
          memoryKey,
          {
            $set: {
              isDeleted: false,
              consecutive_correct: 0,
              status: 'ACTIVE',
              last_mode: q.mode,
              last_mistake_type: evaluation.mistake_type,
              last_wrong_at: new Date(),
              custom_snapshot: item.lexical_item_id.startsWith('card:')
                ? word
                : null,
            },
            $inc: { wrong_count: 1 },
            $setOnInsert: { first_wrong_at: new Date() },
          },
          { upsert: true, session: transaction },
        );
      } else if (wrong && wrong.status === 'ACTIVE') {
        const streak = (wrong.consecutive_correct || 0) + 1;
        await wrongCollection.updateOne(
          { _id: wrong._id },
          {
            $set: {
              consecutive_correct: streak,
              status: streak >= 2 ? 'RECOVERED' : 'ACTIVE',
            },
          },
          { session: transaction },
        );
      }
      const isRecoveryAttempt = item.first_attempt_correct === false;
      const isRecoveredNow = isRecoveryAttempt && evaluation.is_correct;
      const feedback = JSON.parse(
        JSON.stringify({
          result: evaluation.result,
          is_correct: evaluation.is_correct,
          is_near_correct: evaluation.is_near_correct,
          word: word.w,
          correct_answer: ['MULTIPLE_CHOICE', 'FLASHCARD'].includes(q.mode)
            ? meaning.d
            : word.w,
          meaning_vi: meaning.d,
          is_recovery: isRecoveryAttempt,
          is_recovered: isRecoveredNow,
          message:
            q.mode === 'FLASHCARD'
              ? 'Đã lưu mức tự đánh giá.'
              : isRecoveredNow
                ? 'Xuất sắc! Bạn đã phục hồi thành công từ vựng này 🎯'
                : evaluation.message,
          progress: this.progress(row),
          revision: state.revision + 1,
        }),
      );
      const record = {
        question_id: q.id,
        request_key: dto.request_key,
        item_id: item.id,
        answer_raw: dto.answer_raw,
        mode: q.mode,
        is_correct: evaluation.is_correct,
        feedback,
      };
      state.records.push(record);
      state.current.feedback = feedback;
      state.draft = {};
      state.revision++;
      await this.sessionItemModel.create(
        [
          {
            review_session_id: sessionId,
            question_id: q.id,
            queue_item_id: item.id,
            lexical_item_id: item.lexical_item_id,
            meaning_index: item.meaning_index,
            review_mode: q.mode,
            user_answer: dto.answer_raw,
            correct_answer: word.w,
            result: evaluation.result,
            is_correct: evaluation.is_correct,
            mistake_type: evaluation.mistake_type,
            srs_grade: evaluation.srs_grade,
            time_spent_seconds: time,
            feedback,
          },
        ],
        { session: transaction },
      );
      const date = new Date().toLocaleDateString('sv-SE', {
        timeZone: 'Asia/Ho_Chi_Minh',
      });
      await this.db.collection('vocabulary_daily_stats').updateOne(
        { _id: `${userId}:${date}` as any },
        {
          $set: { user_id: userId, date },
          $addToSet: {
            word_ids: item.lexical_item_id,
            memory_ids: `${item.lexical_item_id}:${item.meaning_index}`,
          },
          $inc: {
            attempts: 1,
            correct: evaluation.is_correct ? 1 : 0,
            quiz_attempts: q.mode === 'FLASHCARD' ? 0 : 1,
            quiz_correct:
              q.mode !== 'FLASHCARD' && evaluation.is_correct ? 1 : 0,
            active_study_seconds: time,
          },
        },
        { upsert: true, session: transaction },
      );
      await this.sessions().updateOne(
        { _id: row._id },
        { $set: { learning_state: state } },
        { session: transaction },
      );
      return { ...feedback, revision: state.revision };
    });
  }
  async completeSession(userId: string, sessionId: string, role?: string) {
    return this.atomic(async (transaction) => {
      const row = await this.own(userId, sessionId, transaction, role),
        state = row.learning_state;
      if (state.summary) return state.summary;
      if (state.items.some((i) => !i.resolved))
        throw new ConflictException(
          'Còn thẻ chưa hoàn tất. Hãy tiếp tục hoặc tạm dừng phiên.',
        );
      const totalItems = state.items.length;
      const firstTryCorrect = state.items.filter((i: any) => i.first_attempt_correct === true).length;
      const recoveredItems = state.items.filter((i: any) => i.recovered).length;

      const quiz = state.records.filter((r) => r.mode !== 'FLASHCARD'),
        correctItems = new Set(
          quiz.filter((r) => r.is_correct).map((r) => r.item_id),
        );
      const skillModes = {
        meaning: ['MULTIPLE_CHOICE', 'REVERSE'],
        spelling: ['TYPE_WORD'],
        listening: ['LISTEN_TYPE'],
        context: ['CONTEXT'],
      },
        skills = {};
      for (const [key, modes] of Object.entries(skillModes)) {
        const records = quiz.filter((r) => modes.includes(r.mode));
        skills[key] = records.length
          ? Math.round(
            (records.filter((r) => r.is_correct).length / records.length) *
            100,
          )
          : null;
      }
      const seconds = this.elapsed(row),
        accuracyPercent = quiz.length && totalItems
          ? Math.round((firstTryCorrect / totalItems) * 100)
          : null,
        summary = {
          session_id: sessionId,
          session_type: row.session_type,
          total_words: new Set(state.items.map((i) => i.lexical_item_id)).size,
          total_items: totalItems,
          correct_count: firstTryCorrect,
          first_try_correct_count: firstTryCorrect,
          recovered_count: recoveredItems,
          resolved_count: totalItems,
          accuracy_percent: accuracyPercent,
          assessment_type: quiz.length ? 'TESTED' : 'SELF_REPORTED',
          skill_breakdown: skills,
          attempts: state.records.length,
          quiz_attempts: quiz.length,
          self_ratings: state.records.filter((r) => r.mode === 'FLASHCARD')
            .length,
          duration_seconds: seconds,
          learning_time_seconds: row.session_type === 'LEARN_NEW' ? seconds : 0,
          review_time_seconds: row.session_type === 'REVIEW' ? seconds : 0,
          weak_words: state.items
            .filter((i) => i.incorrect > 0)
            .map((i) => ({
              id: i.lexical_item_id,
              lexical_item_id: i.lexical_item_id,
              meaning_index: i.meaning_index,
              word: i.word.w,
              meaningVi: i.word.m[0].d,
              incorrect_count: i.incorrect,
              recovered: Boolean(i.recovered),
            })),
        };
      state.summary = summary;
      state.active_seconds = seconds;
      state.running_since = null;
      state.revision++;
      await this.sessions().updateOne(
        { _id: row._id },
        {
          $set: {
            status: 'COMPLETED',
            learning_state: state,
            ended_at: new Date(),
            duration_seconds: seconds,
            cards_reviewed: state.items.length,
            correct_count: correctItems.size,
            accuracy_percent: summary.accuracy_percent,
          },
        },
        { session: transaction },
      );
      const date = new Date().toLocaleDateString('sv-SE', {
        timeZone: 'Asia/Ho_Chi_Minh',
      });
      await this.db.collection('vocabulary_daily_stats').updateOne(
        { _id: `${userId}:${date}` as any },
        {
          $set: { user_id: userId, date },
          $inc: {
            total_sessions: 1,
            active_study_seconds: Math.max(
              0,
              seconds - (state.accounted_seconds || 0),
            ),
          },
        },
        { upsert: true, session: transaction },
      );
      const event = {
        study_date: date,
        quiz_attempts: quiz.length,
        quiz_correct: quiz.filter((r) => r.is_correct).length,
        self_ratings: summary.self_ratings,
        event_id: `vocabulary:${sessionId}`,
        event: 'VOCABULARY_SESSION_COMPLETED',
        completed_at: new Date().toISOString(),
        user_id: userId,
        session_id: sessionId,
        session_type: row.session_type,
        duration_seconds: seconds,
        learning_time_seconds: summary.learning_time_seconds,
        review_time_seconds: summary.review_time_seconds,
        vocab_reviewed: state.items.length,
        correct_count: correctItems.size,
        accuracy_percent: summary.accuracy_percent,
      };
      await this.outboxService.createEvent(
        'user_queue',
        'VOCABULARY_SESSION_COMPLETED',
        event,
        transaction,
      );
      await this.outboxService.createEvent(
        'vocabulary_stats_queue',
        'VOCABULARY_STATS',
        event,
        transaction,
      );
      if (row.deck_id) {
        const deckCards = await this.flashcardModel
          .find({ deck_id: String(row.deck_id), status: 'ACTIVE' })
          .session(transaction)
          .lean();
        const allMemory = await this.db
          .collection('user_vocabulary_progress')
          .find(
            { user_id: userId, isDeleted: { $ne: true } },
            { session: transaction },
          )
          .toArray();
        const memoryByKey = new Map<string, any>();
        for (const memory of allMemory) {
          if (typeof memory.lexical_item_id !== 'string' || typeof (memory.meaning_index || 0) !== 'number') continue;
          const key = `${memory.lexical_item_id}:${memory.meaning_index || 0}`;
          if (!memoryByKey.has(key)) memoryByKey.set(key, memory);
        }
        const matched = deckCards.map((card) =>
          memoryByKey.get(`${String(card.lexical_item_id || `card:${card._id}`)}:${card.meaning_index || 0}`),
        );
        const mastered = matched.filter((m) => m?.status === 'MASTERED').length,
          learned = matched.filter((m) => m?.total_reviews > 0).length;
        await this.db.collection('flashcard_deck_enrollments').updateOne(
          { user_id: userId, deck_id: row.deck_id },
          {
            $set: {
              last_review_at: new Date(),
              total_cards: deckCards.length,
              mastered_count: mastered,
              learning_count: learned - mastered,
              progress_percent: deckCards.length
                ? Math.round((learned / deckCards.length) * 100)
                : 0,
            },
            $inc: { total_reviews: 1 },
          },
          { session: transaction },
        );
      }

      return summary;
    });
  }
}
