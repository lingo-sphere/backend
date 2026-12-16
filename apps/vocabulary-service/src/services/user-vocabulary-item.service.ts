import {
  countValidSavedVocabulary,
  publishSavedVocabularyUpdate,
  readVocabularyMap,
} from './vocabulary-reader';
import { escapeVocabularySearch, requireLearner } from './vocabulary-policy';
import {
  normalizeSpeakingWord,
  speakingWordSourceKey,
  SpeakingWordSource,
} from '@libs/common/src/utils/speaking-vocabulary.util';
import { RedisService } from '@libs/common/src/redis/redis.service';
/**
 * @file user-vocabulary-item.service.ts
 * @description Service quản lý user vocabulary items (saved meanings)
 */

import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  UserVocabularyItem,
  UserVocabularyItemDocument,
} from '@apps/vocabulary-service/src/schemas/user-vocabulary-item.schema';
import {
  Vocabulary,
  VocabularyDocument,
} from '@apps/vocabulary-service/src/schemas/vocabulary.schema';

@Injectable()
export class UserVocabularyItemService {
  private readonly logger = new Logger(UserVocabularyItemService.name);

  constructor(
    @InjectModel(UserVocabularyItem.name)
    private readonly userVocabularyItemModel: Model<UserVocabularyItemDocument>,
    @InjectModel(Vocabulary.name)
    private readonly vocabularyModel: Model<VocabularyDocument>,
    @Optional()
    private readonly redisService?: RedisService,
  ) {}

  async saveFromSpeaking(
    userId: string,
    input: {
      lexical_item_id: string;
      meaning_index: number;
      confirm_word?: boolean;
      source: SpeakingWordSource;
    },
  ) {
    requireLearner(userId);
    const source = input?.source;
    if (
      !source ||
      !/^[a-f\d]{24}$/i.test(source.attempt_id || '') ||
      !/^[a-f\d]{24}$/i.test(source.exercise_id || '') ||
      !Number.isInteger(source.turn_number) ||
      source.turn_number < 0 ||
      source.turn_number > 40 ||
      typeof source.original_word !== 'string' ||
      !source.original_word.trim() ||
      source.original_word.length > 120 ||
      source.source_key !==
        speakingWordSourceKey(
          source.attempt_id,
          source.turn_number,
          source.original_word,
          source.source_kind,
        ) ||
      !Number.isFinite(Date.parse(source.recorded_at))
    )
      throw new BadRequestException('Nguồn bài Speaking không hợp lệ');
    if (
      typeof input.lexical_item_id !== 'string' ||
      !input.lexical_item_id.trim()
    )
      throw new BadRequestException('Mã từ vựng không hợp lệ');
    const vocab = (
      await readVocabularyMap(this.vocabularyModel.db, [input.lexical_item_id])
    ).get(input.lexical_item_id);
    if (!vocab) throw new NotFoundException('Không tìm thấy từ trong từ điển');
    const confirmationNeeded =
      source.requires_confirmation ||
      normalizeSpeakingWord(vocab.w) !==
        normalizeSpeakingWord(source.original_word);
    if (confirmationNeeded && input.confirm_word !== true)
      throw new BadRequestException('Hãy xác nhận từ muốn học trước khi lưu');
    const saved = await this.saveVocabulary(
      userId,
      input.lexical_item_id,
      input.meaning_index,
    );
    const validNumber = (value: unknown, max = Infinity) =>
      typeof value === 'number' &&
      Number.isFinite(value) &&
      value >= 0 &&
      value <= max
        ? value
        : null;
    const safeSource: SpeakingWordSource = {
      source_kind: source.source_kind === 'WRITING' ? 'WRITING' : 'SPEAKING',
      source_key: source.source_key,
      attempt_id: source.attempt_id,
      exercise_id: source.exercise_id,
      exercise_title: String(source.exercise_title || 'Speaking').slice(0, 300),
      turn_number: source.turn_number,
      original_word: source.original_word,
      confirmed_word: vocab.w,
      transcript: String(source.transcript || '').slice(0, 1000),
      recorded_at: new Date(source.recorded_at).toISOString(),
      accuracy: validNumber(source.accuracy, 100),
      offset_seconds: validNumber(source.offset_seconds),
      duration_seconds: validNumber(source.duration_seconds),
      requires_confirmation: Boolean(confirmationNeeded),
    };
    await this.userVocabularyItemModel.updateOne(
      {
        user_id: userId,
        lexical_item_id: input.lexical_item_id,
        meaning_index: input.meaning_index,
        'speaking_sources.source_key': { $ne: source.source_key },
      },
      { $push: { speaking_sources: { $each: [safeSource], $slice: -10 } } },
    );
    // Tự động đưa từ vựng lỗi từ Speaking/Writing vào hàng đợi SRS (user_vocabulary_progress)
    const now = new Date();
    const weaknessTag =
      safeSource.source_kind === 'WRITING' ? 'CONTEXT' : 'LISTENING';
    await this.vocabularyModel.db
      .collection('user_vocabulary_progress')
      .updateOne(
        {
          user_id: userId,
          lexical_item_id: input.lexical_item_id,
          meaning_index: input.meaning_index,
        },
        {
          $setOnInsert: {
            user_id: userId,
            lexical_item_id: input.lexical_item_id,
            meaning_index: input.meaning_index,
            status: 'LEARNING',
            repetitions: 0,
            interval_days: 0,
            stability: 0.5,
            ease_factor: 2.5,
            lapses: 0,
            total_reviews: 0,
            total_quiz_attempts: 0,
            total_quiz_correct: 0,
            total_self_ratings: 0,
            due_type: 'DUE',
            isDeleted: false,
            created_at: now,
          },
          $min: { due_at: now },
          $addToSet: { weakness_tags: weaknessTag },
          $set: { updated_at: now, isDeleted: false },
        },
        { upsert: true },
      );
    return {
      ...saved,
      lexical_item_id: input.lexical_item_id,
      meaning_index: input.meaning_index,
      word: vocab.w,
      source: safeSource,
    };
  }

  async speakingSavedStatus(userId: string, keys: string[]) {
    requireLearner(userId);
    if (
      !Array.isArray(keys) ||
      keys.length > 100 ||
      keys.some(
        (key) =>
          typeof key !== 'string' ||
          key.length > 180 ||
          !/^(?:writing:)?[a-f\d]{24}:\d{1,2}:.+$/i.test(key),
      )
    )
      throw new BadRequestException('Danh sách nguồn từ không hợp lệ');
    if (!keys.length) return [];
    const requested = new Set(keys);
    const rows = await this.userVocabularyItemModel
      .find({ user_id: userId, 'speaking_sources.source_key': { $in: keys } })
      .sort({ updated_at: -1, _id: -1 })
      .select('lexical_item_id meaning_index speaking_sources')
      .lean();
    return rows.flatMap((row) =>
      (row.speaking_sources || [])
        .filter((source) => requested.has(source.source_key))
        .map((source) => ({
          source_kind: source.source_kind === 'WRITING' ? 'WRITING' : 'SPEAKING',
      source_key: source.source_key,
          lexical_item_id: row.lexical_item_id,
          meaning_index: row.meaning_index,
          word: source.confirmed_word || source.original_word,
        })),
    );
  }

  /**
   * Lưu một meaning vào danh sách đã lưu
   */
  async saveVocabulary(
    userId: string,
    lexicalItemId: string,
    meaningIndex: number,
  ) {
    // Query directly as string - _id in DB is string, not ObjectId
    const vocab = (
      await readVocabularyMap(this.vocabularyModel.db, [lexicalItemId])
    ).get(lexicalItemId);

    if (!vocab) {
      throw new NotFoundException(
        `Không tìm thấy từ vựng với ID: ${lexicalItemId}`,
      );
    }

    // Validate meaning_index hợp lệ
    requireLearner(userId);
    if (
      !Number.isInteger(meaningIndex) ||
      meaningIndex < 0 ||
      meaningIndex >= (vocab.m?.length || 0)
    ) {
      throw new BadRequestException(
        `Meaning index không hợp lệ. Chỉ có ${vocab.m?.length || 0} meanings.`,
      );
    }

    // Upsert
    const saved = await this.userVocabularyItemModel.findOneAndUpdate(
      {
        user_id: userId,
        lexical_item_id: lexicalItemId,
        meaning_index: meaningIndex,
      },
      {
        $setOnInsert: {
          user_id: userId,
          lexical_item_id: lexicalItemId,
          meaning_index: meaningIndex,
          saved_at: new Date(),
        },
      },
      { upsert: true, new: true, runValidators: true },
    );

    this.logger.log(
      `User ${userId} saved vocabulary ${lexicalItemId} meaning ${meaningIndex}`,
    );

    const savedCount = await countValidSavedVocabulary(
      this.vocabularyModel.db,
      userId,
    );
    await publishSavedVocabularyUpdate(this.redisService, {
      user_id: userId,
      saved_count: savedCount,
      action: 'SAVED',
      saved_id: saved._id?.toString(),
      lexical_item_id: lexicalItemId,
      meaning_index: meaningIndex,
    });

    return {
      success: true,
      saved_id: saved._id?.toString(),
      saved_count: savedCount,
      message: 'Đã lưu từ vựng',
    };
  }

  /**
   * Xóa một meaning khỏi danh sách đã lưu
   */
  async unsaveVocabulary(
    userId: string,
    lexicalItemId: string,
    meaningIndex: number,
  ) {
    requireLearner(userId);
    if (!Number.isInteger(meaningIndex) || meaningIndex < 0)
      throw new BadRequestException('Nghĩa không hợp lệ');
    await this.userVocabularyItemModel.deleteOne({
      user_id: userId,
      lexical_item_id: lexicalItemId,
      meaning_index: meaningIndex,
    });

    this.logger.log(
      `User ${userId} unsaved vocabulary ${lexicalItemId} meaning ${meaningIndex}`,
    );

    const savedCount = await countValidSavedVocabulary(
      this.vocabularyModel.db,
      userId,
    );
    await publishSavedVocabularyUpdate(this.redisService, {
      user_id: userId,
      saved_count: savedCount,
      action: 'UNSAVED',
      lexical_item_id: lexicalItemId,
      meaning_index: meaningIndex,
    });

    return {
      success: true,
      saved_count: savedCount,
      message: 'Đã bỏ lưu từ vựng',
    };
  }

  /**
   * Lấy danh sách từ đã lưu của user (có pagination)
   */
  async getSavedVocabulary(userId: string, page = 1, limit = 20, search = '') {
    requireLearner(userId);
    page = Number.isFinite(page) ? Math.max(1, Math.floor(page)) : 1;
    limit = Number.isFinite(limit)
      ? Math.max(1, Math.min(100, Math.floor(limit)))
      : 20;
    const pipeline: any[] = [
      { $match: { user_id: userId } },
      {
        $lookup: {
          from: 'vocabularies',
          let: { id: '$lexical_item_id' },
          pipeline: [
            {
              $match: {
                $expr: { $eq: [{ $toString: '$_id' }, '$$id'] },
                isDeleted: { $ne: true },
              },
            },
          ],
          as: 'vocab',
        },
      },
      { $unwind: '$vocab' },
      { $set: { meaning: { $arrayElemAt: ['$vocab.m', '$meaning_index'] } } },
      { $match: { meaning: { $ne: null, $exists: true } } },
    ];
    if (search.trim()) {
      const regex = escapeVocabularySearch(search.trim().slice(0, 200));
      pipeline.push({
        $match: {
          $or: [
            { 'vocab.w': { $regex: regex, $options: 'i' } },
            { 'meaning.d': { $regex: regex, $options: 'i' } },
            { 'meaning.sm': { $regex: regex, $options: 'i' } },
            { 'meaning.p': { $regex: regex, $options: 'i' } },
          ],
        },
      });
    }
    pipeline.push(
      { $sort: { saved_at: -1, _id: -1 } },
      {
        $facet: {
          items: [{ $skip: (page - 1) * limit }, { $limit: limit }],
          count: [{ $count: 'total' }],
        },
      },
    );
    const [result] = await this.userVocabularyItemModel.aggregate(pipeline);
    const total = result?.count[0]?.total || 0;
    return {
      items: (result?.items || []).map((saved: any) => ({
        saved_id: String(saved._id),
        lexical_item_id: saved.lexical_item_id,
        word: saved.vocab.w,
        ipa: saved.vocab.p,
        part_of_speech: saved.meaning.p || '',
        cefr: saved.vocab.l,
        meaning_index: saved.meaning_index,
        meaning: saved.meaning.sm || saved.meaning.d || '',
        examples: (saved.meaning.ex || [])
          .slice(0, 2)
          .map((ex: any) => ({ en: ex.e, vi: ex.v })),
        audio_us: saved.vocab.us,
        audio_uk: saved.vocab.uk,
        saved_at: saved.saved_at,
        speaking_sources: saved.speaking_sources || [],
      })),
      pagination: {
        page,
        limit,
        total,
        total_pages: Math.ceil(total / limit) || 1,
      },
    };
  }

  /**
   * Kiểm tra một meaning có được lưu không
   */
  async isVocabularySaved(
    userId: string,
    lexicalItemId: string,
    meaningIndex: number,
  ): Promise<boolean> {
    const count = await this.userVocabularyItemModel.countDocuments({
      user_id: userId,
      lexical_item_id: lexicalItemId,
      meaning_index: meaningIndex,
    });
    return count > 0;
  }

  /**
   * Lấy danh sách saved meaning indices cho một vocabulary
   */
  async getSavedMeaningIndices(
    userId: string,
    lexicalItemId: string,
  ): Promise<number[]> {
    const savedItems = await this.userVocabularyItemModel
      .find({ user_id: userId, lexical_item_id: lexicalItemId })
      .lean()
      .exec();
    return savedItems.map((item) => item.meaning_index);
  }
}
