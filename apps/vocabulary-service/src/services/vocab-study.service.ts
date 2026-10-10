// Service quản lý các phiên ôn tập từ vựng, theo dõi tiến độ ghi nhớ và cài đặt học tập.

import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { OutboxService, RedisService, ValidateObjectId } from '@libs/common/src';
import { ReviewSession, ReviewSessionModel } from '@apps/vocabulary-service/src/schemas/review-session.schema';
import { ReviewSessionItem, ReviewSessionItemModel } from '@apps/vocabulary-service/src/schemas/review-session-item.schema';
import { UserVocabularyProgress, UserVocabularyProgressModel } from '@apps/vocabulary-service/src/schemas/user-vocabulary-progress.schema';
import { UserLearningSetting, UserLearningSettingModel } from '@apps/vocabulary-service/src/schemas/user-learning-setting.schema';
import { FlashcardDeckEnrollment, FlashcardDeckEnrollmentModel } from '@apps/vocabulary-service/src/schemas/flashcard-deck-enrollment.schema';
import { StartReviewSessionDto, SubmitReviewSessionDto } from '@apps/vocabulary-service/src/dto/review-session.dto';
import { UpdateLearningSettingsDto } from '@apps/vocabulary-service/src/dto/learning-settings.dto';

@Injectable()
export class VocabStudyService {
  private readonly logger = new Logger(VocabStudyService.name);

  constructor(
    @InjectModel(ReviewSession.name) private readonly sessionModel: ReviewSessionModel,
    @InjectModel(ReviewSessionItem.name) private readonly sessionItemModel: ReviewSessionItemModel,
    @InjectModel(UserVocabularyProgress.name) private readonly progressModel: UserVocabularyProgressModel,
    @InjectModel(UserLearningSetting.name) private readonly settingModel: UserLearningSettingModel,
    @InjectModel(FlashcardDeckEnrollment.name) private readonly enrollmentModel: FlashcardDeckEnrollmentModel,
    private readonly outboxService: OutboxService,
    private readonly redisService: RedisService,
  ) {}

  async startReviewSession(userId: string, dto: StartReviewSessionDto) {
    const { deck_id, session_mode, review_type } = dto;
    return this.sessionModel.create({
      user_id: userId,
      deck_id,
      session_mode,
      review_type,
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
        hints_used: item.hints_used,
        time_spent_seconds: item.time_spent_seconds,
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
    const totalDurationSeconds = duration_seconds ? duration_seconds : Math.round((endedAt.getTime() - session.started_at.getTime()) / 1000);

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

    // Cập nhật bộ đếm tiến độ học hàng ngày trên Redis (Real-time Daily Counter)
    try {
      const todayStr = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
      const dailyKey = `vocab:daily:${userId}:${todayStr}`;
      const existing = (await this.redisService.get<{
        words_reviewed: number;
        correct_count: number;
        total_sessions: number;
        active_study_seconds?: number;
      }>(dailyKey)) || {
        words_reviewed: 0,
        correct_count: 0,
        total_sessions: 0,
        active_study_seconds: 0,
      };

      existing.words_reviewed += totalCards;
      existing.correct_count += correctCount;
      existing.total_sessions += 1;
      existing.active_study_seconds = (existing.active_study_seconds || 0) + totalDurationSeconds;

      // Lưu 48 giờ để tự dọn dẹp sau 2 ngày
      await this.redisService.set(dailyKey, existing, 172800);
    } catch (err: unknown) {
      this.logger.warn(`[Redis Daily Counter] Không thể cập nhật tiến độ ngày: ${(err as Error)?.message}`);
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

  /**
   * Lấy cài đặt học tập từ vựng của user:
   * 1. Ưu tiên đọc từ Redis Cache O(1)
   * 2. Nếu cache miss -> Query MongoDB và đẩy vào Redis Cache (TTL 7 ngày)
   */
  @ValidateObjectId()
  async getLearningSettings(userId: string) {
    const cacheKey = `vocab:settings:${userId}`;
    try {
      const cached = await this.redisService.get<UserLearningSetting>(cacheKey);
      if (cached) {
        return cached;
      }
    } catch (err: unknown) {
      this.logger.warn(`[Redis Settings Cache Miss/Error] ${(err as Error)?.message}`);
    }

    let settings = await this.settingModel.findOne({ user_id: userId });
    if (!settings) {
      settings = await this.settingModel.create({
        user_id: userId,
        daily_new_cards_limit: 20,
        cards_per_session: 20,
        daily_review_limit: 100,
      });
    }

    try {
      await this.redisService.set(cacheKey, settings.toObject ? settings.toObject() : settings, 604800);
    } catch (err: unknown) {
      this.logger.warn(`[Redis Settings Set Error] ${(err as Error)?.message}`);
    }

    return settings;
  }

  /**
   * Cập nhật cài đặt học tập từ vựng:
   * 1. Lưu vĩnh viễn vào MongoDB (Single source of truth)
   * 2. Ghi đè vào Redis Cache (TTL 7 ngày)
   */
  @ValidateObjectId()
  async updateLearningSettings(userId: string, dto: UpdateLearningSettingsDto) {
    const cacheKey = `vocab:settings:${userId}`;
    const rawGoal = dto.daily_goal ?? dto.daily_new_cards_limit ?? dto.daily_new_words_target;
    const safeGoal = rawGoal !== undefined ? Math.min(Math.max(rawGoal, 5), 20) : undefined;

    const updateSet: Record<string, unknown> = {};
    if (safeGoal !== undefined) {
      updateSet.daily_new_cards_limit = safeGoal;
      updateSet.daily_new_words_target = safeGoal;
    }
    if (dto.cards_per_session !== undefined) updateSet.cards_per_session = dto.cards_per_session;
    if (dto.daily_review_limit !== undefined) updateSet.daily_review_limit = dto.daily_review_limit;
    if (dto.audio_autoplay !== undefined) updateSet.auto_play_audio = dto.audio_autoplay;
    if (dto.preferred_accent !== undefined) updateSet.preferred_voice = dto.preferred_accent;
    if (dto.enable_spaced_repetition !== undefined) updateSet.enable_spaced_repetition = dto.enable_spaced_repetition;
    if (dto.show_ipa !== undefined) updateSet.show_ipa = dto.show_ipa;
    if (dto.show_example_sentence !== undefined) updateSet.show_examples_first = dto.show_example_sentence;

    const updated = await this.settingModel.findOneAndUpdate(
      { user_id: userId },
      { $set: updateSet },
      { new: true, upsert: true },
    );

    const resultObj = updated?.toObject ? updated.toObject() : updated;

    try {
      await this.redisService.set(cacheKey, resultObj, 604800);
    } catch (err: unknown) {
      this.logger.warn(`[Redis Settings Sync Error] ${(err as Error)?.message}`);
    }

    return resultObj;
  }

  /**
   * Lấy tiến độ học thời gian thực trong ngày hôm nay từ Redis:
   */
  @ValidateObjectId()
  async getDailyProgress(userId: string) {
    const todayStr = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
    const dailyKey = `vocab:daily:${userId}:${todayStr}`;

    const [dailyData, settings] = await Promise.all([
      this.redisService.get<{
        words_reviewed: number;
        correct_count: number;
        total_sessions: number;
        active_study_seconds?: number;
      }>(dailyKey),
      this.getLearningSettings(userId),
    ]);

    const wordsReviewed = dailyData?.words_reviewed || 0;
    const correctCount = dailyData?.correct_count || 0;
    const activeStudySeconds = dailyData?.active_study_seconds || 0;
    const dailyGoal = (settings as any)?.daily_new_cards_limit || (settings as any)?.daily_goal || 20;

    return {
      date: todayStr,
      daily_goal: dailyGoal,
      words_reviewed_today: wordsReviewed,
      correct_count_today: correctCount,
      accuracy_today: wordsReviewed > 0 ? Math.round((correctCount / wordsReviewed) * 100) : 100,
      total_sessions_today: dailyData?.total_sessions || 0,
      study_time_seconds: activeStudySeconds,
      is_goal_met: wordsReviewed >= dailyGoal,
    };
  }
}
