// Service quản lý bài tập luyện nói và chấm điểm phát âm.

import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { OutboxService, ValidateObjectId } from '@libs/common/src';
import { SpeakingExercise, SpeakingExerciseModel } from '@apps/practice-service/src/schemas/speaking-exercise.schema';
import { SpeakingAttempt, SpeakingAttemptModel } from '@apps/practice-service/src/schemas/speaking-attempt.schema';
import { CreateSpeakingExerciseDto, SubmitSpeakingAttemptDto } from '@apps/practice-service/src/dto/speaking-exercise.dto';

@Injectable()
export class SpeakingPracticeService {
  constructor(
    @InjectModel(SpeakingExercise.name) private readonly speakingModel: SpeakingExerciseModel,
    @InjectModel(SpeakingAttempt.name) private readonly speakingAttemptModel: SpeakingAttemptModel,
    private readonly outboxService: OutboxService,
  ) {}

  async createSpeakingExercise(dto: CreateSpeakingExerciseDto, creatorId?: string) {
    const { title, title_vi, description, exercise_type, prompt_text_en, prompt_text_vi, prompt_media_id, reference_media_id, source_text, target_lexical_item_ids, expected_keywords, preparation_time_seconds, response_time_seconds } = dto;
    return this.speakingModel.create({
      title,
      title_vi,
      description,
      exercise_type,
      prompt_text_en,
      prompt_text_vi,
      prompt_media_id,
      reference_media_id,
      source_text,
      target_lexical_item_ids: target_lexical_item_ids,
      expected_keywords: expected_keywords,
      preparation_time_seconds: preparation_time_seconds,
      response_time_seconds: response_time_seconds,
      created_by: creatorId,
      status: 'PUBLISHED',
    });
  }

  async getAllSpeakingExercises(exerciseType?: string) {
    const filter: Record<string, unknown> = { status: 'PUBLISHED' };
    if (exerciseType) filter.exercise_type = exerciseType;
    return this.speakingModel.find(filter).sort({ created_at: -1 }).exec();
  }

  @ValidateObjectId()
  async getSpeakingExerciseById(id: string) {
    const exercise = await this.speakingModel.findById(id).exec();
    if (!exercise) throw new NotFoundException(`Không tìm thấy bài nói ${id}`);
    return exercise;
  }

  async submitSpeakingAttempt(userId: string, dto: SubmitSpeakingAttemptDto) {
    const { exercise_id, session_id, recording_media_id, recording_duration_seconds, transcription, pronunciation_score, fluency_score, overall_score } = dto;
    const exercise = await this.speakingModel.findById(exercise_id);
    if (!exercise) throw new NotFoundException('Không tìm thấy bài luyện nói');

    const exactPronunciation = pronunciation_score !== undefined ? pronunciation_score : 0;
    const exactFluency = fluency_score !== undefined ? fluency_score : 0;
    const exactOverall = overall_score !== undefined ? overall_score : 0;

    const attempt = await this.speakingAttemptModel.create({
      user_id: userId,
      exercise_id,
      session_id,
      recording_media_id,
      recording_duration_seconds: recording_duration_seconds ? recording_duration_seconds : 0,
      transcription: transcription ? transcription : '',
      pronunciation_score: exactPronunciation,
      fluency_score: exactFluency,
      grammar_score: exactOverall,
      vocabulary_score: exactOverall,
      overall_score: exactOverall,
      domain: 'SPEAKING',
      status: 'COMPLETED',
      completed_at: new Date(),
    });

    await this.outboxService.createEvent('user_queue', 'SPEAKING_COMPLETED', {
      event: 'SPEAKING_COMPLETED',
      user_id: userId,
      exercise_id,
      domain: 'SPEAKING',
      xp_earned: 50,
      overall_score: exactOverall,
      timestamp: new Date().toISOString(),
    });

    return attempt;
  }
}
