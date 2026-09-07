// Service quản lý bài tập luyện nghe, phân đoạn audio và nộp bài chính tả.

import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { OutboxService, ValidateObjectId } from '@libs/common/src';
import { ListeningExercise, ListeningExerciseModel } from '@apps/practice-service/src/schemas/listening-exercise.schema';
import { TranscriptSegment, TranscriptSegmentModel } from '@apps/practice-service/src/schemas/transcript-segment.schema';
import { BlankConfiguration, BlankConfigurationModel } from '@apps/practice-service/src/schemas/blank-configuration.schema';
import { BlankDefinition, BlankDefinitionModel } from '@apps/practice-service/src/schemas/blank-definition.schema';
import { ListeningAttempt, ListeningAttemptModel } from '@apps/practice-service/src/schemas/listening-attempt.schema';
import { ListeningBlankAttempt, ListeningBlankAttemptModel } from '@apps/practice-service/src/schemas/listening-blank-attempt.schema';
import { CreateListeningExerciseDto, CreateTranscriptSegmentDto, SubmitListeningDictationDto } from '@apps/practice-service/src/dto/listening-exercise.dto';

@Injectable()
export class ListeningPracticeService {
  constructor(
    @InjectModel(ListeningExercise.name) private readonly listeningModel: ListeningExerciseModel,
    @InjectModel(TranscriptSegment.name) private readonly segmentModel: TranscriptSegmentModel,
    @InjectModel(BlankConfiguration.name) private readonly blankConfigModel: BlankConfigurationModel,
    @InjectModel(BlankDefinition.name) private readonly blankDefModel: BlankDefinitionModel,
    @InjectModel(ListeningAttempt.name) private readonly listeningAttemptModel: ListeningAttemptModel,
    @InjectModel(ListeningBlankAttempt.name) private readonly blankAttemptModel: ListeningBlankAttemptModel,
    private readonly outboxService: OutboxService,
  ) {}

  async createListeningExercise(dto: CreateListeningExerciseDto, creatorId?: string) {
    const { title, title_vi, description, media_id, media_type, duration_seconds, transcript, toeic_part, difficulty_level, target_lexical_item_ids } = dto;
    return this.listeningModel.create({
      title,
      title_vi,
      description,
      media_id,
      media_type,
      duration_seconds,
      transcript,
      toeic_part,
      difficulty_level,
      target_lexical_item_ids: target_lexical_item_ids,
      creator_id: creatorId,
      status: 'PUBLISHED',
    });
  }

  async getAllListeningExercises(toeicPart?: number, difficulty?: string) {
    const filter: Record<string, unknown> = { status: 'PUBLISHED' };
    if (toeicPart) filter.toeic_part = Number(toeicPart);
    if (difficulty) filter.difficulty_level = difficulty;
    return this.listeningModel.find(filter).sort({ created_at: -1 }).exec();
  }

  @ValidateObjectId()
  async getListeningExerciseById(id: string) {
    const exercise = await this.listeningModel.findById(id).exec();
    if (!exercise) throw new NotFoundException(`Không tìm thấy bài nghe ${id}`);
    const segments = await this.segmentModel.find({ exercise_id: id }).sort({ segment_index: 1 }).exec();
    const blankConfig = await this.blankConfigModel.findOne({ exercise_id: id }).exec();
    return { ...exercise.toObject(), segments, blank_configuration: blankConfig };
  }

  async createTranscriptSegment(dto: CreateTranscriptSegmentDto) {
    const { exercise_id, segment_index, start_time, end_time, text_en, text_vi, speaker } = dto;
    return this.segmentModel.create({
      exercise_id,
      segment_index,
      start_time,
      end_time,
      text_en,
      text_vi,
      speaker: speaker,
    });
  }

  async submitListeningDictation(userId: string, dto: SubmitListeningDictationDto) {
    const { exercise_id, config_id, current_difficulty, answers } = dto;
    const exercise = await this.listeningModel.findById(exercise_id);
    if (!exercise) throw new NotFoundException('Không tìm thấy bài nghe');

    let correctCount = 0;
    const totalBlanks = answers.length;

    const attempt = await this.listeningAttemptModel.create({
      user_id: userId,
      exercise_id,
      config_id,
      current_difficulty: current_difficulty,
      total_questions: totalBlanks,
      total_correct: 0,
      total_incorrect: 0,
      score_percent: 0,
      answers,
      domain: 'LISTENING',
      status: 'COMPLETED',
      completed_at: new Date(),
    });

    for (const ans of answers) {
      const blankDef = await this.blankDefModel.findById(ans.blank_id);
      const isCorrect = blankDef
        ? blankDef.correct_answer.toLowerCase().trim() === ans.user_answer.toLowerCase().trim() ||
          blankDef.alternative_answers?.some((alt) => alt.toLowerCase().trim() === ans.user_answer.toLowerCase().trim())
        : false;

      if (isCorrect) correctCount++;

      await this.blankAttemptModel.create({
        attempt_id: attempt._id,
        blank_id: ans.blank_id,
        segment_id: ans.segment_id,
        user_answer: ans.user_answer,
        correct_answer: blankDef?.correct_answer,
        is_correct: !!isCorrect,
        hints_used: ans.hints_used,
        time_spent_seconds: ans.time_spent,
        lexical_item_id: blankDef?.lexical_item_id,
      });
    }

    const scorePercent = totalBlanks > 0 ? (correctCount / totalBlanks) * 100 : 0;
    const updatedAttempt = await this.listeningAttemptModel.findByIdAndUpdate(
      attempt._id,
      {
        $set: {
          total_correct: correctCount,
          total_incorrect: totalBlanks - correctCount,
          score_percent: scorePercent,
        },
      },
      { new: true },
    );

    await this.outboxService.createEvent('user_queue', 'LISTENING_COMPLETED', {
      event: 'LISTENING_COMPLETED',
      user_id: userId,
      exercise_id,
      domain: 'LISTENING',
      xp_earned: correctCount * 15,
      score_percent: scorePercent,
    });

    return updatedAttempt;
  }
}
