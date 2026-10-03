/**
 * @file speaking-practice.service.ts
 * @description Service quản lý bài tập luyện nói
 */

import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { OutboxService, ValidateObjectId } from '@libs/common/src';
import { SpeakingExercise, SpeakingExerciseModel } from '../schemas/speaking-exercise.schema';
import { SpeakingAttempt, SpeakingAttemptModel } from '../schemas/speaking-attempt.schema';
import { CreateSpeakingExerciseDto, SubmitSpeakingAttemptDto } from '../dto/speaking-exercise.dto';
import { UserPracticeProfileService } from './user-practice-profile.service';

@Injectable()
export class SpeakingPracticeService {
  private readonly logger = new Logger(SpeakingPracticeService.name);

  constructor(
    @InjectModel(SpeakingExercise.name) private readonly speakingModel: SpeakingExerciseModel,
    @InjectModel(SpeakingAttempt.name) private readonly speakingAttemptModel: SpeakingAttemptModel,
    private readonly outboxService: OutboxService,
    private readonly profileService: UserPracticeProfileService,
  ) { }

  async createSpeakingExercise(dto: CreateSpeakingExerciseDto, creatorId?: string) {
    const { title, title_vi, description, description_vi, exercise_type, context_id, context_path,
      prompt_text_en, prompt_text_vi, prompt_media_id, reference_media_id, source_text, source_text_vi,
      target_lexical_item_ids, target_phonetics_knowledge_ids, target_grammar_knowledge_ids,
      expected_keywords, expected_structure, rubric, max_score, preparation_time_seconds,
      response_time_seconds, difficulty_level, cefr_level, estimated_minutes } = dto;

    return this.speakingModel.create({
      title, title_vi, description, description_vi, exercise_type, context_id,
      context_path: context_path || [], prompt_text_en, prompt_text_vi, prompt_media_id,
      reference_media_id, source_text, source_text_vi,
      target_lexical_item_ids: target_lexical_item_ids || [],
      target_phonetics_knowledge_ids: target_phonetics_knowledge_ids || [],
      target_grammar_knowledge_ids: target_grammar_knowledge_ids || [],
      expected_keywords: expected_keywords || [], expected_structure: expected_structure || [],
      rubric: rubric || {}, max_score: max_score || 5,
      preparation_time_seconds: preparation_time_seconds || 30,
      response_time_seconds: response_time_seconds || 45,
      difficulty_level, cefr_level, estimated_minutes,
      creator_id: creatorId, status: 'PUBLISHED',
    });
  }

  async getAllSpeakingExercises(exerciseType?: string, contextId?: string) {
    const filter: Record<string, unknown> = { status: 'PUBLISHED' };
    if (exerciseType) filter.exercise_type = exerciseType;
    if (contextId) filter.context_id = contextId;
    return this.speakingModel.find(filter).sort({ created_at: -1 }).exec();
  }

  @ValidateObjectId()
  async getSpeakingExerciseById(id: string) {
    const exercise = await this.speakingModel.findById(id).exec();
    if (!exercise) throw new NotFoundException(`Không tìm thấy bài nói ${id}`);
    return exercise;
  }

  async submitSpeakingAttempt(userId: string, dto: SubmitSpeakingAttemptDto) {
    const { exercise_id, session_id, recording_media_id, recording_duration_seconds, transcription,
      pronunciation_score, fluency_score, grammar_score, vocabulary_score,
      coherence_score, content_score, overall_score } = dto;

    const exercise = await this.speakingModel.findById(exercise_id);
    if (!exercise) throw new NotFoundException('Không tìm thấy bài luyện nói');

    const attempt = await this.speakingAttemptModel.create({
      user_id: userId, exercise_id, session_id, recording_media_id,
      recording_duration_seconds: recording_duration_seconds || 0, transcription: transcription || '',
      pronunciation_score: pronunciation_score || 0, fluency_score: fluency_score || 0,
      grammar_score: grammar_score || 0, vocabulary_score: vocabulary_score || 0,
      coherence_score: coherence_score || 0, content_score: content_score || 0,
      overall_score: overall_score || 0, domain: 'SPEAKING',
      exercise_type: exercise.exercise_type, context_id: exercise.context_id,
      status: 'COMPLETED', completed_at: new Date(),
    });

    // Update profile stats with all 6 AI scores
    try {
      await this.profileService.updateSpeakingStats(userId, {
        pronunciation_score: pronunciation_score || 0,
        fluency_score: fluency_score || 0,
        grammar_score: grammar_score || 0,
        vocabulary_score: vocabulary_score || 0,
        coherence_score: coherence_score || 0,
        content_score: content_score || 0,
        overall_score: overall_score || 0,
      });
    } catch (profileErr) {
      this.logger.warn(`Failed to update speaking profile stats: ${profileErr}`);
    }

    await this.outboxService.createEvent('user_queue', 'SPEAKING_COMPLETED', {
      event: 'SPEAKING_COMPLETED', user_id: userId, exercise_id, domain: 'SPEAKING',
      xp_earned: Math.round((overall_score || 0) * 10), overall_score: overall_score || 0,
    });

    return attempt;
  }
}
