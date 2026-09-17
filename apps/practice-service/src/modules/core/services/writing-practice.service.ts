/**
 * @file writing-practice.service.ts
 * @description Service quản lý bài tập luyện viết
 */

import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { OutboxService, ValidateObjectId } from '@libs/common/src';
import { DiscoveryClientService } from '@libs/config/src';
import { WritingExercise, WritingExerciseModel } from '../schemas/writing-exercise.schema';
import { WritingSubmission, WritingSubmissionModel } from '../schemas/writing-submission.schema';
import { WritingAiEvaluation, WritingAiEvaluationModel } from '../schemas/writing-ai-evaluation.schema';
import { CreateWritingExerciseDto, SubmitWritingSubmissionDto } from '../dto/writing-exercise.dto';

export interface AiWritingEvaluationPayload {
  overall_score?: number;
  detailed_feedback?: string;
  strengths?: string[];
  weaknesses?: string[];
  grammar_errors?: Array<{ type?: string; original?: string; correction?: string; explanation?: string }>;
  vocabulary_suggestions?: string[];
  improvement_tips?: string[];
}

@Injectable()
export class WritingPracticeService {
  private readonly logger = new Logger(WritingPracticeService.name);

  constructor(
    @InjectModel(WritingExercise.name) private readonly exerciseModel: WritingExerciseModel,
    @InjectModel(WritingSubmission.name) private readonly submissionModel: WritingSubmissionModel,
    @InjectModel(WritingAiEvaluation.name) private readonly evaluationModel: WritingAiEvaluationModel,
    private readonly outboxService: OutboxService,
    private readonly discoveryClientService: DiscoveryClientService,
  ) {}

  async createWritingExercise(dto: CreateWritingExerciseDto, creatorId?: string) {
    const { title, title_vi, description, description_vi, exercise_type, context_id, context_path,
      grammar_knowledge_id, instruction_en, instruction_vi, prompt_text, prompt_text_vi, prompt_image_id,
      source_text, source_text_vi, word_pool, word_pool_instruction, reference_answer, alternative_answers,
      keywords, target_grammar_structures, rubric, min_words, max_words, difficulty_level, cefr_level } = dto;

    return this.exerciseModel.create({
      title, title_vi, description, description_vi, exercise_type, context_id,
      context_path: context_path || [], grammar_knowledge_id, instruction_en, instruction_vi,
      prompt_text, prompt_text_vi, prompt_image_id, source_text, source_text_vi,
      word_pool: word_pool || [], word_pool_instruction, reference_answer,
      alternative_answers: alternative_answers || [], keywords: keywords || [],
      target_grammar_structures: target_grammar_structures || [],
      rubric: rubric || {}, min_words: min_words || 0, max_words: max_words || 0,
      difficulty_level: difficulty_level || 'MEDIUM', cefr_level: cefr_level || 'B1',
      creator_id: creatorId, status: 'PUBLISHED',
    });
  }

  async getAllWritingExercises(writingLevel?: string, exerciseType?: string, contextId?: string) {
    const filter: Record<string, unknown> = { status: 'PUBLISHED' };
    if (writingLevel) filter.cefr_level = writingLevel;
    if (exerciseType) filter.exercise_type = exerciseType;
    if (contextId) filter.context_id = contextId;
    return this.exerciseModel.find(filter).sort({ created_at: -1 }).exec();
  }

  @ValidateObjectId()
  async getWritingExerciseById(id: string) {
    const exercise = await this.exerciseModel.findById(id).exec();
    if (!exercise) throw new NotFoundException(`Không tìm thấy bài viết ${id}`);
    return exercise;
  }

  async submitWritingSubmission(userId: string, dto: SubmitWritingSubmissionDto) {
    const { exercise_id, session_id, user_content, time_spent_seconds } = dto;
    const exercise = await this.exerciseModel.findById(exercise_id);
    if (!exercise) throw new NotFoundException('Không tìm thấy bài viết');

    let evaluation: AiWritingEvaluationPayload | null = null;
    try {
      evaluation = await this.discoveryClientService.callService<AiWritingEvaluationPayload>(
        'ai-service', '/ai/writing/evaluate', { body: { content: user_content, exercise_id }, timeout: 10000 },
      );
    } catch (error) {
      this.logger.warn(`AI evaluation failed: ${error}`);
    }

    const overallScore = evaluation?.overall_score || 0;
    const submission = await this.submissionModel.create({
      user_id: userId, exercise_id, session_id, user_content,
      ai_evaluation: evaluation ? { ...evaluation, evaluated_at: new Date() } : undefined,
      overall_score: overallScore, time_spent_seconds: time_spent_seconds || 0,
      word_count: user_content.split(/\s+/).length, status: 'COMPLETED', completed_at: new Date(),
    });

    await this.outboxService.createEvent('user_queue', 'WRITING_COMPLETED', {
      event: 'WRITING_COMPLETED', user_id: userId, exercise_id, domain: 'WRITING',
      xp_earned: Math.round(overallScore), overall_score: overallScore,
    });

    return submission;
  }
}
