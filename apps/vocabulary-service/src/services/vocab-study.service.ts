// Service quản lý các phiên ôn tập từ vựng, theo dõi tiến độ ghi nhớ và cài đặt học tập.

import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { OutboxService, ValidateObjectId } from '@libs/common/src';
import { ReviewSession, ReviewSessionModel } from '@apps/vocabulary-service/src/schemas/review-session.schema';
import { ReviewSessionItem, ReviewSessionItemModel } from '@apps/vocabulary-service/src/schemas/review-session-item.schema';
import { UserVocabularyProgress, UserVocabularyProgressModel } from '@apps/vocabulary-service/src/schemas/user-vocabulary-progress.schema';
import { UserLearningSetting, UserLearningSettingModel } from '@apps/vocabulary-service/src/schemas/user-learning-setting.schema';
import { FlashcardDeckEnrollment, FlashcardDeckEnrollmentModel } from '@apps/vocabulary-service/src/schemas/flashcard-deck-enrollment.schema';
import { StartReviewSessionDto, SubmitReviewSessionDto } from '@apps/vocabulary-service/src/dto/review-session.dto';
import { UpdateLearningSettingsDto } from '@apps/vocabulary-service/src/dto/learning-settings.dto';

@Injectable()
export class VocabStudyService {
  constructor(
    @InjectModel(ReviewSession.name) private readonly sessionModel: ReviewSessionModel,
    @InjectModel(ReviewSessionItem.name) private readonly sessionItemModel: ReviewSessionItemModel,
    @InjectModel(UserVocabularyProgress.name) private readonly progressModel: UserVocabularyProgressModel,
    @InjectModel(UserLearningSetting.name) private readonly settingModel: UserLearningSettingModel,
    @InjectModel(FlashcardDeckEnrollment.name) private readonly enrollmentModel: FlashcardDeckEnrollmentModel,
    private readonly outboxService: OutboxService,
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
