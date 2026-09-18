/**
 * @file srs.service.ts
 * @description Service quản lý lịch ôn tập lặp lại ngắt quãng (Spaced Repetition)
 */

import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { SpacedRepetitionSchedule, SpacedRepetitionScheduleModel } from '../schemas/spaced-repetition-schedule.schema';
import { CreateSrsItemDto, SubmitSrsReviewDto } from '../dto/spaced-repetition.dto';

@Injectable()
export class SrsService {
  constructor(@InjectModel(SpacedRepetitionSchedule.name) private readonly srsModel: SpacedRepetitionScheduleModel) { }

  async createSrsItem(userId: string, dto: CreateSrsItemDto) {
    const { content_type, content_id, deck_id, context_id, context_path, grammar_knowledge_id,
      phonetics_knowledge_id, vocabulary_id, question_id, mistake_id, meaning_index, classification_snapshot } = dto;

    const existing = await this.srsModel.findOne({ user_id: userId, content_type, content_id, isDeleted: false });
    if (existing) return existing;

    return this.srsModel.create({
      user_id: userId, content_type, content_id, deck_id, context_id,
      context_path: context_path || [], grammar_knowledge_id, phonetics_knowledge_id,
      vocabulary_id, question_id, mistake_id, meaning_index: meaning_index || 0,
      due_at: new Date(), due_type: 'NEW', interval_days: 1, repetitions: 0,
      ease_factor: 2.5, lapses: 0, total_reviews: 0, correct_reviews: 0,
      classification_snapshot, status: 'PENDING',
    });
  }

  async getDueSrsItems(userId: string, contentType?: string) {
    const filter: Record<string, unknown> = { user_id: userId, due_at: { $lte: new Date() }, status: 'PENDING', isDeleted: false };
    if (contentType) filter.content_type = contentType;
    return this.srsModel.find(filter).sort({ due_at: 1, priority: -1 }).limit(30).exec();
  }

  async getDueSrsItemsByContext(userId: string, contextId: string, limit = 20) {
    return this.srsModel.find({ user_id: userId, context_id: contextId, due_at: { $lte: new Date() }, status: 'PENDING', isDeleted: false })
      .sort({ due_at: 1, priority: -1 }).limit(limit).exec();
  }

  async getDueSrsItemsByGrammar(userId: string, grammarKnowledgeId: string, limit = 20) {
    return this.srsModel.find({ user_id: userId, grammar_knowledge_id: grammarKnowledgeId, due_at: { $lte: new Date() }, status: 'PENDING', isDeleted: false })
      .sort({ due_at: 1 }).limit(limit).exec();
  }

  async getSrsStats(userId: string) {
    const stats = await this.srsModel.aggregate([
      { $match: { user_id: userId, isDeleted: false } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);
    const byContentType = await this.srsModel.aggregate([
      { $match: { user_id: userId, isDeleted: false } },
      { $group: { _id: '$content_type', count: { $sum: 1 }, due_count: { $sum: { $cond: [{ $and: [{ $lte: ['$due_at', new Date()] }, { $eq: ['$status', 'PENDING'] }] }, 1, 0] } } } },
    ]);
    return {
      by_status: stats.reduce((acc, s) => ({ ...acc, [s._id]: s.count }), {}),
      by_content_type: byContentType.reduce((acc, s) => ({ ...acc, [s._id]: { total: s.count, due: s.due_count } }), {})
    };
  }

  async submitSrsReview(userId: string, dto: SubmitSrsReviewDto) {
    const { srs_id, grade } = dto;
    const srsItem = await this.srsModel.findOne({ _id: srs_id, user_id: userId, isDeleted: false });
    if (!srsItem) throw new NotFoundException('Không tìm thấy mục ôn tập');

    let { interval_days, repetitions, ease_factor, lapses, total_reviews, correct_reviews } = srsItem;
    let due_type = srsItem.due_type;

    if (grade >= 3) {
      if (repetitions === 0) interval_days = 1;
      else if (repetitions === 1) interval_days = 6;
      else interval_days = Math.round(interval_days * ease_factor);
      repetitions += 1; total_reviews += 1; correct_reviews += 1;
      due_type = repetitions > 2 ? 'REVIEW' : 'LEARNING';
    } else {
      repetitions = 0; interval_days = 1; lapses += 1; total_reviews += 1;
      due_type = lapses > 2 ? 'RELEARNING' : 'LEARNING';
    }

    ease_factor = Math.max(1.3, ease_factor + (0.1 - (5 - grade) * (0.08 + (5 - grade) * 0.02)));
    const nextDueAt = new Date(Date.now() + interval_days * 24 * 60 * 60 * 1000);

    return this.srsModel.findByIdAndUpdate(srs_id, {
      $set: {
        interval_days, repetitions, ease_factor: Number(ease_factor.toFixed(2)), lapses, due_at: nextDueAt,
        due_type, total_reviews, correct_reviews, last_interval_days: interval_days, status: 'PENDING', completed_at: new Date()
      },
    }, { new: true });
  }

  async deleteSrsItem(userId: string, srsId: string) {
    return this.srsModel.findOneAndUpdate({ _id: srsId, user_id: userId }, { $set: { isDeleted: true, deletedAt: new Date() } });
  }

  async resetSrsItem(userId: string, srsId: string) {
    return this.srsModel.findOneAndUpdate({ _id: srsId, user_id: userId },
      { $set: { due_type: 'NEW', interval_days: 0, repetitions: 0, lapses: 0, due_at: new Date(), status: 'PENDING' } }, { new: true });
  }
}
