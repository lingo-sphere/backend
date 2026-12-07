import { escapeVocabularySearch, requireLearner } from './vocabulary-policy';
/**
 * @file user-wrong-word.service.ts
 * @description Quản lý danh sách từ học viên làm sai (Wrong Words Collection với Eviction Strategy và Quota 100)
 */

import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import {
  UserWrongWord,
  UserWrongWordModel,
  WrongWordStatus,
} from '../schemas/user-wrong-word.schema';

@Injectable()
export class UserWrongWordService {
  private readonly logger = new Logger(UserWrongWordService.name);
  private readonly DEFAULT_LIMIT = 100;

  constructor(
    @InjectModel(UserWrongWord.name)
    private readonly wrongWordModel: UserWrongWordModel,
  ) {}

  /**
   * Ghi nhận một từ làm sai vào sổ từ sai của user
   * Áp dụng chiến lược: Không trùng lặp, Eviction khi đầy 100 từ
   */
  async recordWrongWord(
    userId: string,
    lexicalItemId: string,
    mode: string,
    mistakeType: string,
    maxLimit: number = this.DEFAULT_LIMIT,
  ): Promise<void> {
    try {
      const existing = await this.wrongWordModel.findOne({
        user_id: userId,
        lexical_item_id: lexicalItemId,
        isDeleted: false,
      });

      if (existing) {
        // Đã có trong danh sách -> Cập nhật số lần sai và đưa lại trạng thái ACTIVE
        await this.wrongWordModel.updateOne(
          { _id: existing._id },
          {
            $inc: { wrong_count: 1 },
            $set: {
              consecutive_correct: 0,
              last_mode: mode,
              last_mistake_type: mistakeType,
              status: WrongWordStatus.ACTIVE,
              last_wrong_at: new Date(),
            },
          },
        );
        return;
      }

      // Chưa có trong danh sách -> Kiểm tra quota
      const currentCount = await this.wrongWordModel.countDocuments({
        user_id: userId,
        isDeleted: false,
      });

      if (currentCount >= maxLimit) {
        // Đã chạm ngưỡng 100 từ -> Tiến hành Eviction Strategy
        // Bước 1: Ưu tiên replace từ đã RECOVERED cũ nhất
        const recoveredCandidate = await this.wrongWordModel
          .findOne({
            user_id: userId,
            status: WrongWordStatus.RECOVERED,
            isDeleted: false,
          })
          .sort({ last_wrong_at: 1 });

        if (recoveredCandidate) {
          await this.wrongWordModel.updateOne(
            { _id: recoveredCandidate._id },
            {
              $set: {
                lexical_item_id: lexicalItemId,
                wrong_count: 1,
                consecutive_correct: 0,
                last_mode: mode,
                last_mistake_type: mistakeType,
                status: WrongWordStatus.ACTIVE,
                first_wrong_at: new Date(),
                last_wrong_at: new Date(),
              },
            },
          );
          return;
        }

        // Bước 2: Nếu cả 100 từ đều ACTIVE -> Replace từ có wrong_count thấp nhất và lâu nhất (LRU)
        const lruCandidate = await this.wrongWordModel
          .findOne({ user_id: userId, isDeleted: false })
          .sort({ wrong_count: 1, last_wrong_at: 1 });

        if (lruCandidate) {
          await this.wrongWordModel.updateOne(
            { _id: lruCandidate._id },
            {
              $set: {
                lexical_item_id: lexicalItemId,
                wrong_count: 1,
                consecutive_correct: 0,
                last_mode: mode,
                last_mistake_type: mistakeType,
                status: WrongWordStatus.ACTIVE,
                first_wrong_at: new Date(),
                last_wrong_at: new Date(),
              },
            },
          );
          return;
        }
      }

      // Quota còn trống (< 100) -> Thêm mới
      await this.wrongWordModel.create({
        user_id: userId,
        lexical_item_id: lexicalItemId,
        wrong_count: 1,
        consecutive_correct: 0,
        last_mode: mode,
        last_mistake_type: mistakeType,
        status: WrongWordStatus.ACTIVE,
        first_wrong_at: new Date(),
        last_wrong_at: new Date(),
      });
    } catch (err: unknown) {
      this.logger.error(`Lỗi khi lưu wrong word: ${(err as Error)?.message}`);
    }
  }

  /**
   * Ghi nhận học viên ôn tập đúng từ sai
   * Nếu đúng liên tiếp >= 2 lần -> Tự động chuyển status = RECOVERED
   */
  async recordCorrectReview(
    userId: string,
    lexicalItemId: string,
  ): Promise<void> {
    try {
      const item = await this.wrongWordModel.findOne({
        user_id: userId,
        lexical_item_id: lexicalItemId,
        isDeleted: false,
      });

      if (!item) return;

      const nextStreak = item.consecutive_correct + 1;
      const isRecovered = nextStreak >= 2;

      await this.wrongWordModel.updateOne(
        { _id: item._id },
        {
          $inc: { consecutive_correct: 1 },
          $set: {
            status: isRecovered ? WrongWordStatus.RECOVERED : item.status,
          },
        },
      );
    } catch (err: unknown) {
      this.logger.warn(
        `Lỗi khi cập nhật correct review wrong word: ${(err as Error)
          ?.message}`,
      );
    }
  }

  /**
   * Lấy danh sách từ sai của học viên (kèm phân trang và populate từ vựng gốc)
   */
  async getWrongWords(
    userId: string,
    status?: string,
    page = 1,
    limit = 20,
    search = '',
  ) {
    requireLearner(userId);
    page = Number.isFinite(page) ? Math.max(1, Math.floor(page)) : 1;
    limit = Number.isFinite(limit)
      ? Math.max(1, Math.min(100, Math.floor(limit)))
      : 20;
    const base = { user_id: userId, isDeleted: { $ne: true } };
    const pipeline: any[] = [
      {
        $match: {
          ...base,
          ...(status && ['ACTIVE', 'RECOVERED'].includes(status)
            ? { status }
            : {}),
        },
      },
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
      {
        $set: {
          vocab: {
            $ifNull: [{ $arrayElemAt: ['$vocab', 0] }, '$custom_snapshot'],
          },
        },
      },
      // Aggregation does not apply Mongoose defaults to legacy documents.
      { $set: { meaning_index: { $ifNull: ['$meaning_index', 0] } } },
      { $set: { meaning: { $arrayElemAt: ['$vocab.m', '$meaning_index'] } } },
      {
        $match: {
          vocab: { $ne: null, $exists: true },
          meaning: { $ne: null, $exists: true },
        },
      },
    ];
    if (search.trim()) {
      const value = escapeVocabularySearch(search.trim().slice(0, 200));
      pipeline.push({
        $match: {
          $or: [
            { 'vocab.w': { $regex: value, $options: 'i' } },
            { 'meaning.d': { $regex: value, $options: 'i' } },
          ],
        },
      });
    }
    pipeline.push(
      { $sort: { status: 1, last_wrong_at: -1, _id: -1 } },
      {
        $facet: {
          items: [{ $skip: (page - 1) * limit }, { $limit: limit }],
          count: [{ $count: 'total' }],
        },
      },
    );
    const [[result], quota] = await Promise.all([
      this.wrongWordModel.aggregate(pipeline),
      this.wrongWordModel.countDocuments(base),
    ]);
    const total = result?.count?.[0]?.total || 0;
    return {
      items: (result?.items || []).map(({ vocab, meaning, ...item }: any) => ({
        ...item,
        lexical_item_id: String(vocab._id),
        word: vocab.w,
        meaning_vi: meaning.d || '',
        ipa: vocab.p || '',
        audio_url: vocab.us || vocab.uk || '',
        part_of_speech: meaning.p || '',
        cefr: vocab.l || '',
        cefr_level: vocab.l || '',
        example_en: meaning.ex?.[0]?.e || '',
      })),
      pagination: {
        page,
        limit,
        total,
        total_pages: Math.ceil(total / limit) || 1,
        quota_used: quota,
        max_quota: this.DEFAULT_LIMIT,
      },
    };
  }

  /**
   * Lấy danh sách ID từ vựng đang ở trạng thái ACTIVE để khởi tạo session ôn từ sai
   */
  async getActiveWrongVocabIds(
    userId: string,
    limit: number = 20,
  ): Promise<string[]> {
    const records = await this.wrongWordModel
      .find({
        user_id: userId,
        status: WrongWordStatus.ACTIVE,
        isDeleted: false,
      })
      .sort({ wrong_count: -1, last_wrong_at: -1 })
      .limit(limit)
      .select('lexical_item_id')
      .lean()
      .exec();

    return records.map((r: any) => r.lexical_item_id.toString());
  }
}
