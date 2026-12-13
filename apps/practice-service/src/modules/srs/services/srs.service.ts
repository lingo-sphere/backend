/**
 * @file srs.service.ts
 * @description Service quản lý lịch ôn tập lặp lại ngắt quãng (Spaced Repetition)
 */

import { BadRequestException, Injectable, NotFoundException, Logger } from '@nestjs/common';
import { calculateSrsReview } from '@libs/common/src/utils/srs-scheduling.util';
import { InjectModel } from '@nestjs/mongoose';
import { OutboxService } from '@libs/common/src';
import { SpacedRepetitionSchedule, SpacedRepetitionScheduleModel, SrsContentType, SrsDueType } from '../schemas/spaced-repetition-schedule.schema';
import { CreateSrsItemDto, SubmitSrsReviewDto } from '../dto/spaced-repetition.dto';

@Injectable()
export class SrsService {
  private readonly logger = new Logger(SrsService.name);

  constructor(
    @InjectModel(SpacedRepetitionSchedule.name) private readonly srsModel: SpacedRepetitionScheduleModel,
    private readonly outboxService: OutboxService,
  ) { }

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
    return this.srsModel.find(filter).sort({ due_at: 1, priority: -1 }).limit(30).lean().exec();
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

    if (srsItem.content_type === SrsContentType.WRITING && srsItem.writing) throw new BadRequestException('Mục Writing được cập nhật từ bài viết đã chấm, không tự đánh dấu đúng/sai');
    const updated = await this.srsModel.findByIdAndUpdate(srs_id, { $set: calculateSrsReview(srsItem, grade) }, { new: true });

    try {
      await this.outboxService.createEvent('user_queue', 'SRS_REVIEW_COMPLETED', {
        event_id: `srs:${srs_id}:${Date.now()}`,
        event: 'SRS_REVIEW_COMPLETED',
        user_id: userId,
        srs_id,
        content_type: srsItem.content_type,
        content_id: srsItem.content_id,
        grade,
        timestamp: new Date().toISOString(),
      });
    } catch (evtErr) {
      this.logger.warn(`[SrsService] Không thể gửi event SRS_REVIEW_COMPLETED sang user_queue: ${evtErr}`);
    }

    return updated;
  }

  async deleteSrsItem(userId: string, srsId: string) {
    return this.srsModel.findOneAndUpdate({ _id: srsId, user_id: userId }, { $set: { isDeleted: true, deletedAt: new Date() } });
  }

  async resetSrsItem(userId: string, srsId: string) {
    return this.srsModel.findOneAndUpdate({ _id: srsId, user_id: userId },
      { $set: { due_type: 'NEW', interval_days: 0, repetitions: 0, lapses: 0, due_at: new Date(), status: 'PENDING' } }, { new: true });
  }

  /**
   * Ghi nhận và lập lịch lặp lại ngắt quãng SM-2 cho bài tập Luyện nói (Speaking)
   */
  async recordSpeakingReview(
    userId: string,
    exerciseId: string,
    overallScore: number,
    contextId?: string,
    classificationSnapshot?: any,
  ) {
    let grade = 1;
    if (overallScore >= 90) grade = 5;
    else if (overallScore >= 75) grade = 4;
    else if (overallScore >= 60) grade = 3;
    else if (overallScore >= 40) grade = 2;
    else grade = 1;

    let srsItem = await this.srsModel.findOne({
      user_id: userId,
      content_type: SrsContentType.SPEAKING,
      content_id: exerciseId,
      isDeleted: false,
    });

    if (!srsItem) {
      srsItem = await this.srsModel.create({
        user_id: userId,
        content_type: SrsContentType.SPEAKING,
        content_id: exerciseId,
        context_id: contextId,
        due_at: new Date(),
        due_type: SrsDueType.NEW,
        interval_days: 1,
        repetitions: 0,
        ease_factor: 2.5,
        lapses: 0,
        total_reviews: 0,
        correct_reviews: 0,
        classification_snapshot: classificationSnapshot,
        status: 'PENDING',
      });
    } else if (classificationSnapshot !== undefined || contextId !== undefined) {
      const patch: Record<string, any> = {};
      if (classificationSnapshot !== undefined) {
        patch.classification_snapshot = classificationSnapshot;
      }
      if (contextId !== undefined) {
        patch.context_id = contextId;
      }
      await this.srsModel.updateOne({ _id: srsItem._id }, { $set: patch });
    }

    return this.submitSrsReview(userId, {
      srs_id: srsItem._id.toString(),
      grade,
    });
  }

  async getSpeakingSrsItems(userId: string) {
    return this.srsModel.find({
      user_id: userId,
      content_type: SrsContentType.SPEAKING,
      isDeleted: false,
    }).sort({ due_at: 1 }).lean();
  }

  // ============================================================================
  // VOCABULARY ANALYTICS (Phase 3)
  // ============================================================================

  /**
   * Calculate memory strength using Ebbinghaus forgetting curve
   * S = e^(-t/I) where t = days since review, I = interval
   */
  calculateMemoryStrength(intervalDays: number, daysSinceLastReview: number): number {
    if (intervalDays === 0) return 0;
    const strength = Math.exp(-daysSinceLastReview / intervalDays);
    return Math.max(0, Math.min(1, strength)) * 100;
  }

  /**
   * Get full vocabulary analytics
   */
  async getVocabularyAnalytics(userId: string) {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const tomorrow = new Date(today.getTime() + 24 * 60 * 60 * 1000);
    const weekAgo = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);

    // Get all SRS items for vocabulary content type
    const schedules = await this.srsModel.find({
      user_id: userId,
      content_type: 'VOCABULARY',
      isDeleted: false,
    }).lean();

    // Calculate stats
    let totalLearning = 0;
    let totalMastered = 0;
    let highDecayCount = 0;
    let overdueCount = 0;
    let upcomingCount = 0;
    let totalMemoryStrength = 0;
    let wordsReviewed7d = 0;
    let wordsCorrect7d = 0;

    const memoryDistribution = { strong: 0, moderate: 0, weak: 0 };
    const byStatus: Record<string, number> = { NEW: 0, LEARNING: 0, REVIEW: 0, MASTERED: 0 };

    for (const schedule of schedules) {
      // Use updatedAt (from timestamps) or completed_at as last review time
      const lastReviewTime = (schedule as any).updatedAt || schedule.completed_at || schedule.due_at;
      const daysSinceReview = Math.floor((now.getTime() - lastReviewTime.getTime()) / (24 * 60 * 60 * 1000));
      const memoryStrength = this.calculateMemoryStrength(schedule.interval_days || 1, daysSinceReview);

      totalMemoryStrength += memoryStrength;

      // Memory distribution
      if (memoryStrength > 80) memoryDistribution.strong++;
      else if (memoryStrength > 50) memoryDistribution.moderate++;
      else memoryDistribution.weak++;

      // Decay risk
      if (memoryStrength < 50) highDecayCount++;

      // Due status
      if (schedule.due_at && schedule.due_at < today) {
        overdueCount++;
      } else if (schedule.due_at && schedule.due_at < tomorrow) {
        upcomingCount++;
      }

      // Status count (based on SRS status)
      if (schedule.repetitions >= 4 && (schedule.interval_days || 0) >= 21) {
        totalMastered++;
        byStatus.MASTERED++;
      } else if (schedule.repetitions > 0) {
        totalLearning++;
        byStatus.REVIEW++;
      } else {
        byStatus.LEARNING++;
      }

      // 7 day stats - use updatedAt as proxy for last review
      if ((schedule as any).updatedAt && (schedule as any).updatedAt >= weekAgo) {
        wordsReviewed7d++;
        if (schedule.lapses === 0) wordsCorrect7d++;
      }
    }

    // Calculate retention rate
    const retentionRate7d = wordsReviewed7d > 0 ? (wordsCorrect7d / wordsReviewed7d) * 100 : 0;

    return {
      total_saved: schedules.length,
      total_learning: totalLearning,
      total_mastered: totalMastered,
      avg_memory_strength: schedules.length > 0 ? totalMemoryStrength / schedules.length : 0,
      retention_rate_7d: retentionRate7d,
      retention_rate_30d: 0, // Calculate if needed
      high_decay_words: highDecayCount,
      overdue_words: overdueCount,
      upcoming_words: upcomingCount,
      by_status: byStatus,
      by_level: {},
      memory_distribution: memoryDistribution,
    };
  }

  /**
   * Get words needing review sorted by priority
   */
  async getWordsNeedingReview(userId: string, limit: number = 20) {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const schedules = await this.srsModel
      .find({
        user_id: userId,
        content_type: 'VOCABULARY',
        due_at: { $lte: new Date() },
        isDeleted: false,
      })
      .sort({ due_at: 1, priority: -1 })
      .limit(limit)
      .lean();

    return schedules.map(schedule => {
      // Use updatedAt as last review time
      const lastReviewTime = (schedule as any).updatedAt || schedule.completed_at || schedule.due_at;
      const daysSinceReview = Math.floor((now.getTime() - lastReviewTime.getTime()) / (24 * 60 * 60 * 1000));
      const memoryStrength = this.calculateMemoryStrength(schedule.interval_days || 1, daysSinceReview);

      return {
        word_id: schedule.vocabulary_id || schedule.content_id,
        word_text: schedule.vocabulary_id || schedule.content_id, // No word_text field, use vocabulary_id
        memory_strength: memoryStrength,
        interval_days: schedule.interval_days || 1,
        days_since_review: daysSinceReview,
        due_status: schedule.due_at < today ? 'overdue' : 'today',
      };
    });
  }
}
