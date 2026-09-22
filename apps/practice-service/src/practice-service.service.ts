/**
 * @file practice-service.service.ts
 * @description Facade Service điều phối các dịch vụ luyện tập
 */

import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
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

  // ============================================================================
  // User Practice Profile
  // ============================================================================
  async getUserPracticeProfile(userId: string): Promise<Record<string, unknown>> {
    let profile = await this.profileModel.findOne({ user_id: userId, isDeleted: false }).lean().exec();
    if (!profile) {
      // Create default profile if not exists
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
}
