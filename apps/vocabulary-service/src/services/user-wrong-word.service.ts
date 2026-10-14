/**
 * @file user-wrong-word.service.ts
 * @description Quản lý danh sách từ học viên làm sai (Wrong Words Collection với Eviction Strategy và Quota 100)
 */

import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { UserWrongWord, UserWrongWordModel, WrongWordStatus } from '../schemas/user-wrong-word.schema';

@Injectable()
export class UserWrongWordService {
  private readonly logger = new Logger(UserWrongWordService.name);
  private readonly DEFAULT_LIMIT = 100;

  constructor(
    @InjectModel(UserWrongWord.name) private readonly wrongWordModel: UserWrongWordModel,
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
          .findOne({ user_id: userId, status: WrongWordStatus.RECOVERED, isDeleted: false })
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
  async recordCorrectReview(userId: string, lexicalItemId: string): Promise<void> {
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
      this.logger.warn(`Lỗi khi cập nhật correct review wrong word: ${(err as Error)?.message}`);
    }
  }

  /**
   * Lấy danh sách từ sai của học viên (kèm phân trang và populate từ vựng gốc)
   */
  async getWrongWords(
    userId: string,
    status?: string,
    page: number = 1,
    limit: number = 20,
  ) {
    const filter: Record<string, unknown> = { user_id: userId, isDeleted: false };
    if (status) {
      filter.status = status;
    }

    const [total, items] = await Promise.all([
      this.wrongWordModel.countDocuments(filter),
      this.wrongWordModel
        .find(filter)
        .populate('lexical_item_id')
        .sort({ status: 1, last_wrong_at: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
    ]);

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        total_pages: Math.ceil(total / limit) || 1,
        quota_used: total,
        max_quota: this.DEFAULT_LIMIT,
      },
    };
  }

  /**
   * Lấy danh sách ID từ vựng đang ở trạng thái ACTIVE để khởi tạo session ôn từ sai
   */
  async getActiveWrongVocabIds(userId: string, limit: number = 20): Promise<string[]> {
    const records = await this.wrongWordModel
      .find({ user_id: userId, status: WrongWordStatus.ACTIVE, isDeleted: false })
      .sort({ wrong_count: -1, last_wrong_at: -1 })
      .limit(limit)
      .select('lexical_item_id')
      .lean()
      .exec();

    return records.map((r: any) => r.lexical_item_id.toString());
  }
}
