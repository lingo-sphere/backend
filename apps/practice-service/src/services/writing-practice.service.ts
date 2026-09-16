// Service quản lý bài tập luyện viết và tích hợp chấm bài qua AI.

import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { OutboxService, ValidateObjectId } from '@libs/common/src';
import { DiscoveryClientService } from '@libs/config/src';
import { WritingExercise, WritingExerciseModel } from '@apps/practice-service/src/schemas/writing-exercise.schema';
import { WritingSubmission, WritingSubmissionModel } from '@apps/practice-service/src/schemas/writing-submission.schema';
import { WritingAiEvaluation, WritingAiEvaluationModel } from '@apps/practice-service/src/schemas/writing-ai-evaluation.schema';
import { CreateWritingExerciseDto, SubmitWritingSubmissionDto } from '@apps/practice-service/src/dto/writing-exercise.dto';

export interface AiWritingEvaluationPayload {
  overall_score?: number;
  detailed_feedback?: string;
  strengths?: string[];
  weaknesses?: string[];
  grammar_errors?: Array<{
    type?: string;
    original?: string;
    correction?: string;
    explanation?: string;
  }>;
  criteria_scores?: {
    task_achievement?: number;
    coherence_cohesion?: number;
    lexical_resource?: number;
    grammatical_accuracy?: number;
  };
  improved_version?: string;
}

@Injectable()
export class WritingPracticeService {
  private readonly logger = new Logger(WritingPracticeService.name);

  constructor(
    @InjectModel(WritingExercise.name) private readonly writingModel: WritingExerciseModel,
    @InjectModel(WritingSubmission.name) private readonly writingSubmissionModel: WritingSubmissionModel,
    @InjectModel(WritingAiEvaluation.name) private readonly writingEvaluationModel: WritingAiEvaluationModel,
    private readonly outboxService: OutboxService,
    private readonly discoveryClientService: DiscoveryClientService,
  ) {}

  async createWritingExercise(dto: CreateWritingExerciseDto, creatorId?: string) {
    const { title, title_vi, description, exercise_type, writing_level, prompt_en, prompt_vi, instructions, reference_media_id, expected_answer, keywords, min_words, max_words } = dto;
    return this.writingModel.create({
      title,
      title_vi,
      description,
      exercise_type,
      writing_level,
      prompt_en,
      prompt_vi,
      instructions,
      reference_media_id,
      expected_answer,
      keywords: keywords,
      min_words: min_words,
      max_words: max_words,
      created_by: creatorId,
      status: 'PUBLISHED',
    });
  }

  async getAllWritingExercises(writingLevel?: string, exerciseType?: string) {
    const filter: Record<string, unknown> = { status: 'PUBLISHED' };
    if (writingLevel) filter.writing_level = writingLevel;
    if (exerciseType) filter.exercise_type = exerciseType;
    return this.writingModel.find(filter).sort({ created_at: -1 }).exec();
  }

  @ValidateObjectId()
  async getWritingExerciseById(id: string) {
    const exercise = await this.writingModel.findById(id).exec();
    if (!exercise) throw new NotFoundException(`Không tìm thấy bài viết ${id}`);
    const exObj = exercise.toObject ? exercise.toObject() : { ...exercise };
    delete exObj.expected_answer;
    delete exObj.keywords;
    return exObj;
  }

  async submitWritingSubmission(userId: string, dto: SubmitWritingSubmissionDto) {
    const { exercise_id, session_id, content, writing_time_seconds } = dto;
    const exercise = await this.writingModel.findById(exercise_id);
    if (!exercise) throw new NotFoundException('Không tìm thấy bài viết');

    const words = content.trim().split(/\s+/);
    const wordCount = words.length;

    let isCorrect = undefined;
    if (exercise.writing_level === 'BASIC' && exercise.expected_answer) {
      isCorrect = exercise.expected_answer.toLowerCase().trim() === content.toLowerCase().trim();
    }

    let aiEvaluation: AiWritingEvaluationPayload | null = null;

    try {
      interface AiEvaluationResponse {
        output_data: AiWritingEvaluationPayload;
      }
      const aiResponse = await this.discoveryClientService.callService<AiEvaluationResponse>(
        'ai-service',
        `/ai/evaluations/evaluate/${userId}`,
        {
          method: 'POST',
          body: {
            source_service: 'practice',
            source_type: 'WRITING_EXERCISE',
            source_id: exercise_id,
            evaluation_type: 'WRITING',
            input_data: {
              task_prompt: exercise.prompt_en ? exercise.prompt_en : exercise.title,
              student_submission: content,
              writing_level: exercise.writing_level,
              exercise_type: exercise.exercise_type,
            },
          },
          timeout: 20000,
        },
      );
      if (aiResponse) {
        aiEvaluation = aiResponse.output_data;
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Lỗi không xác định';
      this.logger.warn(`AI Service chưa phản hồi (${msg}).`);
    }

    const overallScore = aiEvaluation && aiEvaluation.overall_score !== undefined
      ? Number((aiEvaluation.overall_score / 10).toFixed(1))
      : 0;

    const submission = await this.writingSubmissionModel.create({
      user_id: userId,
      exercise_id,
      session_id,
      content,
      word_count: wordCount,
      overall_score: overallScore,
      task_achievement_score: aiEvaluation?.criteria_scores?.task_achievement ? aiEvaluation.criteria_scores.task_achievement / 10 : overallScore,
      coherence_score: aiEvaluation?.criteria_scores?.coherence_cohesion ? aiEvaluation.criteria_scores.coherence_cohesion / 10 : overallScore,
      lexical_resource_score: aiEvaluation?.criteria_scores?.lexical_resource ? aiEvaluation.criteria_scores.lexical_resource / 10 : overallScore,
      grammatical_accuracy_score: aiEvaluation?.criteria_scores?.grammatical_accuracy ? aiEvaluation.criteria_scores.grammatical_accuracy / 10 : overallScore,
      is_correct: isCorrect,
      correct_answer: exercise.expected_answer,
      writing_time_seconds: writing_time_seconds ? writing_time_seconds : 0,
      domain: 'WRITING',
      status: 'COMPLETED',
      submitted_at: new Date(),
    });

    if (aiEvaluation) {
      await this.writingEvaluationModel.create({
        submission_id: String(submission._id),
        user_id: userId,
        feedback: aiEvaluation.detailed_feedback ? aiEvaluation.detailed_feedback : '',
        strengths: aiEvaluation.strengths ? aiEvaluation.strengths : [],
        improvements: aiEvaluation.weaknesses ? aiEvaluation.weaknesses : [],
        grammar_errors: aiEvaluation.grammar_errors ? aiEvaluation.grammar_errors : [],
        vocabulary_suggestions: aiEvaluation.improved_version ? [aiEvaluation.improved_version] : [],
        raw_ai_response: aiEvaluation,
      });
    }

    await this.outboxService.createEvent('user_queue', 'WRITING_COMPLETED', {
      event: 'WRITING_COMPLETED',
      user_id: userId,
      exercise_id,
      domain: 'WRITING',
      xp_earned: 50,
      overall_score: overallScore,
    });

    return {
      submission,
      ai_evaluation: aiEvaluation,
    };
  }
}
