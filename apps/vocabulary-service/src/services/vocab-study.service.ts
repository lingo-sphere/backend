import { readVocabularyMap } from './vocabulary-reader';
import { ConflictException } from '@nestjs/common';
// Service quản lý các phiên ôn tập từ vựng, theo dõi tiến độ ghi nhớ và cài đặt học tập.

import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import {
  OutboxService,
  RedisService,
  ValidateObjectId,
} from '@libs/common/src';
import {
  ReviewSession,
  ReviewSessionModel,
} from '@apps/vocabulary-service/src/schemas/review-session.schema';
import {
  ReviewSessionItem,
  ReviewSessionItemModel,
} from '@apps/vocabulary-service/src/schemas/review-session-item.schema';
import {
  UserVocabularyProgress,
  UserVocabularyProgressModel,
} from '@apps/vocabulary-service/src/schemas/user-vocabulary-progress.schema';
import {
  UserLearningSetting,
  UserLearningSettingModel,
} from '@apps/vocabulary-service/src/schemas/user-learning-setting.schema';
import {
  FlashcardDeckEnrollment,
  FlashcardDeckEnrollmentModel,
} from '@apps/vocabulary-service/src/schemas/flashcard-deck-enrollment.schema';
import {
  StartReviewSessionDto,
  SubmitReviewSessionDto,
} from '@apps/vocabulary-service/src/dto/review-session.dto';
import { UpdateLearningSettingsDto } from '@apps/vocabulary-service/src/dto/learning-settings.dto';

@Injectable()
export class VocabStudyService {
  private readonly logger = new Logger(VocabStudyService.name);

  constructor(
    @InjectModel(ReviewSession.name)
    private readonly sessionModel: ReviewSessionModel,
    @InjectModel(ReviewSessionItem.name)
    private readonly sessionItemModel: ReviewSessionItemModel,
    @InjectModel(UserVocabularyProgress.name)
    private readonly progressModel: UserVocabularyProgressModel,
    @InjectModel(UserLearningSetting.name)
    private readonly settingModel: UserLearningSettingModel,
    @InjectModel(FlashcardDeckEnrollment.name)
    private readonly enrollmentModel: FlashcardDeckEnrollmentModel,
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
  async submitReviewSession(
    userId: string,
    sessionId: string,
    dto: SubmitReviewSessionDto,
  ) {
    throw new ConflictException(
      'API ôn tập cũ không hỗ trợ chấm an toàn. Hãy cập nhật và dùng learning-sessions.',
    );
  }

  @ValidateObjectId()
  async getUserVocabProgress(userId: string, status?: string) {
    const filter: Record<string, unknown> = { user_id: userId, isDeleted: { $ne: true } };
    if (status) filter.status = status;
    const rows = await this.progressModel.find(filter).lean();
    const words = await readVocabularyMap(
      this.progressModel.db,
      rows.map((row) => String(row.lexical_item_id)),
    );
    return rows.map((row) => ({
      ...row,
      lexical_item_id:
        words.get(String(row.lexical_item_id)) || row.lexical_item_id,
    }));
  }

  /**
   * Lấy cài đặt học tập từ vựng của user:
   * 1. Ưu tiên đọc từ Redis Cache O(1)
   * 2. Nếu cache miss -> Query MongoDB và đẩy vào Redis Cache (TTL 7 ngày)
   */
  @ValidateObjectId()
  async getLearningSettings(userId: string) {
    const settings = await this.settingModel.findOneAndUpdate(
      { user_id: userId },
      {
        $setOnInsert: {
          daily_new_cards_limit: 20,
          cards_per_session: 20,
          daily_review_limit: 100,
        },
      },
      { upsert: true, new: true },
    );

    return settings;
  }

  /**
   * Cập nhật cài đặt học tập từ vựng:
   * 1. Lưu vĩnh viễn vào MongoDB (Single source of truth)
   * 2. Ghi đè vào Redis Cache (TTL 7 ngày)
   */
  @ValidateObjectId()
  async updateLearningSettings(userId: string, dto: UpdateLearningSettingsDto) {
    if (!dto || typeof dto !== 'object' || Array.isArray(dto))
      throw new BadRequestException('Thiết lập không hợp lệ');
    const allowed = [
      'daily_goal',
      'daily_new_cards_limit',
      'daily_new_words_target',
      'cards_per_session',
      'daily_review_limit',
      'daily_review_target',
      'audio_autoplay',
      'preferred_accent',
      'show_ipa',
      'show_example_sentence',
      'enable_spaced_repetition',
    ];
    if (Object.keys(dto).some((key) => !allowed.includes(key)))
      throw new BadRequestException('Có thiết lập chưa được hỗ trợ');
    const cacheKey = `vocab:settings:${userId}`;
    for (const field of [
      'audio_autoplay',
      'preferred_accent',
      'show_ipa',
      'show_example_sentence',
      'enable_spaced_repetition',
    ])
      if (dto[field] !== undefined)
        throw new BadRequestException(
          `Thiết lập ${field} không hỗ trợ tại API này. Âm thanh/IPA dùng User Preferences; SRS luôn bật.`,
        );
    const goal =
      dto.daily_goal ?? dto.daily_new_cards_limit ?? dto.daily_new_words_target;
    const reviewLimit = dto.daily_review_limit ?? dto.daily_review_target;
    const updateSet: Record<string, unknown> = {};
    for (const [field, value, min, max] of [
      ['daily_new_cards_limit', goal, 5, 20],
      ['cards_per_session', dto.cards_per_session, 5, 50],
      ['daily_review_limit', reviewLimit, 1, 200],
    ] as const) {
      if (value === undefined) continue;
      if (!Number.isInteger(value) || value < min || value > max)
        throw new BadRequestException(`${field} phải từ ${min} đến ${max}`);
      updateSet[field] = value;
    }
    if (!Object.keys(updateSet).length)
      throw new BadRequestException('Không có thiết lập được hỗ trợ');

    const updated = await this.settingModel.findOneAndUpdate(
      { user_id: userId },
      { $set: updateSet },
      { new: true, upsert: true },
    );

    const resultObj = updated?.toObject ? updated.toObject() : updated;

    try {
      await this.redisService.set(cacheKey, resultObj, 604800);
    } catch (err: unknown) {
      this.logger.warn(
        `[Redis Settings Sync Error] ${(err as Error)?.message}`,
      );
    }

    return resultObj;
  }

  /**
   * Lấy tiến độ học thời gian thực trong ngày hôm nay từ Redis:
   */
  @ValidateObjectId()
  async getDailyProgress(userId: string) {
    const date = new Date().toLocaleDateString('sv-SE', {
      timeZone: 'Asia/Ho_Chi_Minh',
    });
    const [daily, settings] = await Promise.all([
      this.settingModel.db
        .collection<any>('vocabulary_daily_stats')
        .findOne({ _id: `${userId}:${date}` }),
      this.getLearningSettings(userId),
    ]);
    const words = daily?.word_ids?.length || 0,
      goal = settings.daily_new_cards_limit || 20;
    return {
      date,
      daily_goal: goal,
      words_reviewed_today: words,
      correct_count_today: daily?.quiz_correct || 0,
      accuracy_today: daily?.quiz_attempts
        ? Math.round((daily.quiz_correct / daily.quiz_attempts) * 100)
        : null,
      total_sessions_today: daily?.total_sessions || 0,
      study_time_seconds: daily?.active_study_seconds || 0,
      is_goal_met: words >= goal,
    };
  }
}
