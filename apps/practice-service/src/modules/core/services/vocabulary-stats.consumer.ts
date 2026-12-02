import { BadRequestException, Injectable, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { RabbitMQService } from '@libs/common/src';
import {
  UserPracticeProfile,
  UserPracticeProfileModel,
} from '../schemas/user-practice-profile.schema';
import { UserPracticeProfileService } from './user-practice-profile.service';
import { vocabularyReceiptEvidence } from '../utils/vocabulary-receipt-evidence';

/** A completion receipt and all practice aggregates commit together. */
@Injectable()
export class VocabularyStatsConsumer implements OnModuleInit {
  constructor(
    private readonly rabbit: RabbitMQService,
    @InjectModel(UserPracticeProfile.name)
    private readonly profiles: UserPracticeProfileModel,
    private readonly stats: UserPracticeProfileService,
  ) {}

  async onModuleInit() {
    await this.rabbit.consume('vocabulary_stats_queue', (event) =>
      this.apply(event),
    );
  }

  async apply(event: any): Promise<void> {
    if (
      !event ||
      event.event_id !== `vocabulary:${event.session_id}` ||
      !/^[a-f\d]{24}$/i.test(event.session_id || '') ||
      !event.user_id ||
      !['LEARN_NEW', 'REVIEW'].includes(event.session_type) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(event.study_date || '')
    )
      throw new BadRequestException('Sự kiện vocabulary không hợp lệ');
    for (const field of [
      'duration_seconds',
      'vocab_reviewed',
      'quiz_attempts',
      'quiz_correct',
      'self_ratings',
    ])
      if (!Number.isInteger(event[field]) || event[field] < 0)
        throw new BadRequestException('Số liệu vocabulary không hợp lệ');
    if (event.quiz_correct > event.quiz_attempts)
      throw new BadRequestException('Số câu đúng không hợp lệ');
    const receipts = this.profiles.db.collection<any>(
      'vocabulary_stats_receipts',
    );
    const session = await this.profiles.db.startSession();
    try {
      await session.withTransaction(async () => {
        if (await receipts.findOne({ _id: event.event_id }, { session }))
          return;
        await receipts.insertOne(
          {
            _id: event.event_id,
            user_id: event.user_id,
            received_at: new Date(),
            ...vocabularyReceiptEvidence(event),
          },
          { session },
        );
        await this.stats.updateVocabularyStats(
          event.user_id,
          {
            sessionType: event.session_type,
            durationSeconds: event.duration_seconds,
            learningTimeSeconds: event.learning_time_seconds,
            reviewTimeSeconds: event.review_time_seconds,
            wordsCount: event.vocab_reviewed,
            correctCount: event.correct_count || 0,
            quizAttempts: event.quiz_attempts,
            quizCorrect: event.quiz_correct,
            selfRatings: event.self_ratings,
            date: event.study_date,
          },
          session,
        );
      });
    } catch (error) {
      if (
        error.code !== 11000 ||
        !(await receipts.findOne({ _id: event.event_id }))
      )
        throw error;
    } finally {
      await session.endSession();
    }
  }
}
