// Lưu câu trả lời TOEIC, gồm câu tự luận không có đáp án trắc nghiệm cố định.

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type ExamAnswerDocument = ExamAnswer & Document;
export type ExamAnswerModel = SoftDeleteModel<ExamAnswerDocument>;

@Schema({
  collection: 'toeic_exam_answers',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class ExamAnswer {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'ExamAttempt', index: true })
  attempt_id: string;

  @Prop({ required: true, type: MongooseSchema.Types.Mixed, index: true })
  question_id: string;

  @Prop({ required: false })
  exam_question_id: string;

  @Prop({ required: true, index: true })
  part_number: number;

  @Prop({ required: true })
  question_number: number;

  @Prop({ required: false })
  group_index: number;

  @Prop({ required: false })
  selected_option: string;

  @Prop({ required: false })
  recording_media_id?: string;

  @Prop({ required: false })
  recording_storage_key?: string;

  @Prop({ required: false })
  recording_sha256?: string;

  @Prop({ required: false, default: '' })
  correct_option: string;

  @Prop({ default: false })
  is_correct: boolean;

  @Prop({ default: false })
  is_skipped: boolean;

  @Prop({ default: 3, min: 1, max: 5 })
  confidence_level: number;

  @Prop({ default: 0 })
  answer_time_seconds: number;

  @Prop({ default: false })
  flagged_for_review: boolean;

  @Prop({ required: false })
  whisper_transcript?: string;

  @Prop({ required: false })
  ai_score?: number;

  @Prop({ required: false, type: MongooseSchema.Types.Mixed })
  ai_feedback?: {
    pronunciation_score?: number;
    fluency_score?: number;
    task_achievement_score?: number;
    coherence_score?: number;
    grammar_score?: number;
    vocabulary_score?: number;
    detailed_comment?: string;
    improvement_tips?: string[];
    evaluation_failed?: boolean;
    strengths?: string[];
    weaknesses?: string[];
    grammar_errors?: unknown[];
    vocabulary_errors?: unknown[];
    mispronounced_words?: string[];
    improved_version?: string;
    criteria_scores?: Record<string, number | null | undefined>;
    criteria_feedback?: Record<string, unknown>;
    azure_assessments?: unknown[];
    learning_issues?: unknown[];
    task_assessment?: Record<string, unknown>;
    score_policy?: Record<string, unknown>;
    evaluation_id?: string;
    grading_version?: string;
  };

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const ExamAnswerSchema = SchemaFactory.createForClass(ExamAnswer);
ExamAnswerSchema.plugin(softDeletePlugin);
ExamAnswerSchema.index({ attempt_id: 1, question_id: 1 }, { unique: true });
ExamAnswerSchema.index({ attempt_id: 1, part_number: 1 });
