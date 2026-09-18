/**
 * @file listening-practice.service.ts
 * @description Service quản lý bài tập luyện nghe
 */

import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { OutboxService, ValidateObjectId } from '@libs/common/src';
import { ListeningExercise, ListeningExerciseModel } from '../schemas/listening-exercise.schema';
import { TranscriptSegment, TranscriptSegmentModel } from '../schemas/transcript-segment.schema';
import { BlankConfiguration, BlankConfigurationModel } from '../schemas/blank-configuration.schema';
import { BlankDefinition, BlankDefinitionModel } from '../schemas/blank-definition.schema';
import { ListeningAttempt, ListeningAttemptModel } from '../schemas/listening-attempt.schema';
import { ListeningBlankAttempt, ListeningBlankAttemptModel } from '../schemas/listening-blank-attempt.schema';
import { CreateListeningExerciseDto, CreateTranscriptSegmentDto, SubmitListeningDictationDto } from '../dto/listening-exercise.dto';

@Injectable()
export class ListeningPracticeService {
  constructor(
    @InjectModel(ListeningExercise.name) private readonly listeningModel: ListeningExerciseModel,
    @InjectModel(TranscriptSegment.name) private readonly segmentModel: TranscriptSegmentModel,
    @InjectModel(BlankConfiguration.name) private readonly blankConfigModel: BlankConfigurationModel,
    @InjectModel(BlankDefinition.name) private readonly blankDefinitionModel: BlankDefinitionModel,
    @InjectModel(ListeningAttempt.name) private readonly attemptModel: ListeningAttemptModel,
    @InjectModel(ListeningBlankAttempt.name) private readonly blankAttemptModel: ListeningBlankAttemptModel,
    private readonly outboxService: OutboxService,
  ) {}

  async createListeningExercise(dto: CreateListeningExerciseDto, creatorId?: string) {
    const { title, title_vi, description, description_vi, exercise_type, context_id, context_path,
      audio_url, audio_type, transcript_text, cefr_level, difficulty_level, target_phonemes,
      total_duration_seconds, instructions, rubric, tags, status } = dto;

    return this.listeningModel.create({
      title, title_vi, description, description_vi, exercise_type, context_id,
      context_path: context_path || [], audio_url, audio_type, transcript_text,
      cefr_level: cefr_level || 'B1', difficulty_level: difficulty_level || 'MEDIUM',
      target_phonemes: target_phonemes || [], total_duration_seconds: total_duration_seconds || 0,
      instructions: instructions || [], rubric: rubric || {}, tags: tags || [],
      creator_id: creatorId, status: status || 'PUBLISHED',
    });
  }

  async getAllListeningExercises(difficulty?: string, contextId?: string) {
    const filter: Record<string, unknown> = { status: 'PUBLISHED' };
    if (difficulty) filter.difficulty_level = difficulty;
    if (contextId) filter.context_id = contextId;
    return this.listeningModel.find(filter).sort({ created_at: -1 }).exec();
  }

  @ValidateObjectId()
  async getListeningExerciseById(id: string) {
    const exercise = await this.listeningModel.findById(id).exec();
    if (!exercise) throw new NotFoundException(`Không tìm thấy bài nghe ${id}`);
    return exercise;
  }

  async createTranscriptSegment(dto: CreateTranscriptSegmentDto) {
    const { exercise_id, segment_index, start_time, end_time, text, text_vi, speaker, words } = dto;
    return this.segmentModel.create({
      exercise_id, segment_index, start_time, end_time, text, text_vi, speaker, words: words || [],
    });
  }

  async submitListeningDictation(userId: string, dto: SubmitListeningDictationDto) {
    const { exercise_id, session_id, answers, time_spent_seconds } = dto;
    const exercise = await this.listeningModel.findById(exercise_id);
    if (!exercise) throw new NotFoundException('Không tìm thấy bài nghe');

    const blanks = await this.blankDefinitionModel.find({ exercise_id });
    const blankMap = new Map(blanks.map(b => [b.blank_index, b]));
    let correctCount = 0;
    const processedAnswers = answers.map(ans => {
      const blank = blankMap.get(ans.blank_index);
      const isCorrect = blank && ans.user_answer?.toLowerCase().trim() === blank.correct_answer?.toLowerCase().trim();
      if (isCorrect) correctCount++;
      return { blank_index: ans.blank_index, user_answer: ans.user_answer, correct_answer: blank?.correct_answer, is_correct: isCorrect || false };
    });

    const attempt = await this.attemptModel.create({
      user_id: userId, exercise_id, session_id, answers: processedAnswers,
      total_blanks: blanks.length, correct_count: correctCount,
      score_percent: blanks.length > 0 ? Math.round((correctCount / blanks.length) * 100) : 0,
      time_spent_seconds: time_spent_seconds || 0, status: 'COMPLETED', completed_at: new Date(),
    });

    await this.outboxService.createEvent('user_queue', 'LISTENING_COMPLETED', {
      event: 'LISTENING_COMPLETED', user_id: userId, exercise_id, domain: 'LISTENING',
      xp_earned: correctCount * 10, score_percent: attempt.score_percent,
    });

    return attempt;
  }
}
