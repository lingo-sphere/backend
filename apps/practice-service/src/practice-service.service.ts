// Service điều phối luyện tập 4 kỹ năng, SRS và hồ sơ luyện tập học viên.

import { Injectable, Optional } from '@nestjs/common';
import { InjectModel, InjectConnection } from '@nestjs/mongoose';
import { Connection } from 'mongoose';
import { RedisService } from '@libs/common/src';
import { SrsService } from './modules/srs/services/srs.service';
import { ListeningPracticeService } from './modules/core/services/listening-practice.service';
import { SpeakingPracticeService } from './modules/core/services/speaking-practice.service';
import { WritingPracticeService } from './modules/core/services/writing-practice.service';
import { UserPracticeProfile, UserPracticeProfileModel } from './modules/core/schemas/user-practice-profile.schema';
import { CreateListeningExerciseDto, CreateTranscriptSegmentDto, SubmitListeningDictationDto } from './modules/core/dto/listening-exercise.dto';
import { CreateSpeakingExerciseDto, SubmitSpeakingAttemptDto } from './modules/core/dto/speaking-exercise.dto';
import { CreateWritingExerciseDto, SubmitWritingSubmissionDto } from './modules/core/dto/writing-exercise.dto';
import { CreateSrsItemDto, SubmitSrsReviewDto } from './modules/srs/dto/spaced-repetition.dto';

@Injectable()
export class PracticeServiceService {
  constructor(
    private readonly srsService: SrsService,
    private readonly listeningService: ListeningPracticeService,
    private readonly speakingService: SpeakingPracticeService,
    private readonly writingService: WritingPracticeService,
    @InjectModel(UserPracticeProfile.name) private readonly profileModel: UserPracticeProfileModel,
    @InjectConnection() private readonly connection: Connection,
    @Optional() private readonly redisService?: RedisService,
  ) { }

  getHello(): string {
    return 'Practice Service V2 Running!';
  }

  // ============================================================================
  // SRS Methods
  // ============================================================================
  async createSrsItem(userId: string, dto: CreateSrsItemDto) {
    return this.srsService.createSrsItem(userId, dto);
  }

  async getDueSrsItems(userId: string, contentType?: string) {
    return this.srsService.getDueSrsItems(userId, contentType);
  }

  async submitSrsReview(userId: string, dto: SubmitSrsReviewDto) {
    return this.srsService.submitSrsReview(userId, dto);
  }

  // ============================================================================
  // Listening Methods
  // ============================================================================
  async createListeningExercise(dto: CreateListeningExerciseDto, creatorId?: string) {
    return this.listeningService.createListeningExercise(dto, creatorId);
  }

  async getAllListeningExercises(difficulty?: string) {
    return this.listeningService.getAllListeningExercises(difficulty);
  }

  async getListeningExerciseById(id: string) {
    return this.listeningService.getListeningExerciseById(id);
  }

  async createTranscriptSegment(dto: CreateTranscriptSegmentDto) {
    return this.listeningService.createTranscriptSegment(dto);
  }

  async submitListeningDictation(userId: string, dto: SubmitListeningDictationDto) {
    return this.listeningService.submitListeningDictation(userId, dto);
  }

  // ============================================================================
  // Speaking Methods
  // ============================================================================
  async createSpeakingExercise(dto: CreateSpeakingExerciseDto, creatorId?: string) {
    return this.speakingService.createSpeakingExercise(dto, creatorId);
  }

  async getAllSpeakingExercises(exerciseType?: string) {
    return this.speakingService.getAllSpeakingExercises(exerciseType);
  }

  async getSpeakingExerciseById(id: string) {
    return this.speakingService.getSpeakingExerciseById(id);
  }

  async submitSpeakingAttempt(userId: string, dto: SubmitSpeakingAttemptDto) {
    return this.speakingService.submitSpeakingAttempt(userId, dto);
  }

  // ============================================================================
  // Writing Methods
  // ============================================================================
  async createWritingExercise(dto: CreateWritingExerciseDto, creatorId?: string) {
    return this.writingService.createWritingExercise(dto, creatorId);
  }

  async getAllWritingExercises(writingLevel?: string, exerciseType?: string) {
    return this.writingService.getAllWritingExercises(writingLevel, exerciseType);
  }

  async getWritingExerciseById(id: string) {
    return this.writingService.getWritingExerciseById(id);
  }

  async submitWritingSubmission(userId: string, dto: SubmitWritingSubmissionDto) {
    return this.writingService.submitWritingSubmission(userId, dto);
  }

  async getUserPracticeProfile(userId: string): Promise<Record<string, unknown>> {
    let profile = await this.profileModel.findOne({ user_id: userId, isDeleted: false }).lean().exec();
    if (!profile) {
      profile = await this.profileModel.create({
        user_id: userId,
        total_xp: 0,
        level: 1,
        streak_days: 0,
        total_practice_sessions: 0,
        total_questions_answered: 0,
        total_correct_answers: 0,
        accuracy_rate: 0,
      });
    }
    return profile;
  }

  async resetUserData(userId: string) {
    if (!userId) {
      return { success: false, message: 'Thiếu userId' };
    }

    const collections = [
      'dictation_attempts',
      'listening_attempts',
      'listening_part_attempts',
      'practice_attempts',
      'practice_sessions',
      'practice_review_events',
      'reading_ai_explanations',
      'reading_attempts',
      'reading_sessions',
      'speaking_analyses',
      'speaking_attempts',
      'speaking_grading_requests',
      'user_practice_profiles',
      'user_skill_daily',
      'user_speaking_profiles',
      'user_weaknesses',
      'vocabulary_stats_receipts',
      'dashboard_diagnosis_jobs',
      'writing_grading_requests',
      'writing_learnings',
      'writing_submissions',
      'user_mistakes',
      'pronunciation_attempts',
      'spaced_repetition_schedules',
    ];

    const tasks = collections.map(async (colName) => {
      try {
        const col = this.connection.collection(colName);
        return await col.deleteMany({ user_id: userId });
      } catch {
        return null;
      }
    });

    await Promise.all(tasks);

    if (this.redisService) {
      try {
        await this.redisService.delByPattern(`*practice*${userId}*`);
      } catch {}
    }

    return { success: true, message: 'Đã xóa toàn bộ dữ liệu luyện tập của học viên thành công' };
  }
}
