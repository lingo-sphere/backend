// Service quản lý lịch ôn tập lặp lại ngắt quãng (SRS - Spaced Repetition System).

import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { SpacedRepetitionSchedule, SpacedRepetitionScheduleModel } from '@apps/practice-service/src/schemas/spaced-repetition-schedule.schema';
import { CreateSrsItemDto, SubmitSrsReviewDto } from '@apps/practice-service/src/dto/spaced-repetition.dto';

@Injectable()
export class SrsService {
  constructor(
    @InjectModel(SpacedRepetitionSchedule.name) private readonly srsModel: SpacedRepetitionScheduleModel,
  ) {}

  async createSrsItem(userId: string, dto: CreateSrsItemDto) {
    const { content_type, content_id, deck_id, meaning_index } = dto;
    const existing = await this.srsModel.findOne({
      user_id: userId,
      content_type,
      content_id,
    });

    if (existing) return existing;

    return this.srsModel.create({
      user_id: userId,
      content_type,
      content_id,
      deck_id,
      meaning_index: meaning_index,
      due_at: new Date(),
      due_type: 'NEW',
      interval_days: 1,
      repetitions: 0,
      ease_factor: 2.5,
      lapses: 0,
      status: 'PENDING',
    });
  }

  async getDueSrsItems(userId: string, contentType?: string) {
    const filter: Record<string, unknown> = {
      user_id: userId,
      due_at: { $lte: new Date() },
      status: 'PENDING',
    };
    if (contentType) filter.content_type = contentType;
    return this.srsModel.find(filter).sort({ due_at: 1 }).limit(30).exec();
  }

  async submitSrsReview(userId: string, dto: SubmitSrsReviewDto) {
    const { srs_id, grade } = dto;
    const srsItem = await this.srsModel.findOne({ _id: srs_id, user_id: userId });
    if (!srsItem) throw new NotFoundException('Không tìm thấy mục ôn tập');

    let { interval_days, repetitions, ease_factor, lapses } = srsItem;

    if (grade >= 3) {
      if (repetitions === 0) {
        interval_days = 1;
      } else if (repetitions === 1) {
        interval_days = 6;
      } else {
        interval_days = Math.round(interval_days * ease_factor);
      }
      repetitions += 1;
    } else {
      repetitions = 0;
      interval_days = 1;
      lapses += 1;
    }

    ease_factor = Math.max(1.3, ease_factor + (0.1 - (5 - grade) * (0.08 + (5 - grade) * 0.02)));
    const nextDueAt = new Date(Date.now() + interval_days * 24 * 60 * 60 * 1000);

    return this.srsModel.findByIdAndUpdate(
      srs_id,
      {
        $set: {
          interval_days,
          repetitions,
          ease_factor: Number(ease_factor.toFixed(2)),
          lapses,
          due_at: nextDueAt,
          due_type: repetitions > 2 ? 'REVIEW' : 'LEARNING',
          status: 'PENDING',
          completed_at: new Date(),
        },
      },
      { new: true },
    );
  }
}
