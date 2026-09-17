/**
 * @file writing-ai-evaluation.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể writing-ai-evaluation
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type WritingAiEvaluationDocument = WritingAiEvaluation & Document;
export type WritingAiEvaluationModel = SoftDeleteModel<WritingAiEvaluationDocument>;

export interface WritingErrorItem {
  type: string;
  severity?: 'LOW' | 'MEDIUM' | 'HIGH';
  original: string;
  correction: string;
  explanation: string;
}

export interface WritingCriteriaScores {
  task_achievement?: number;
  coherence?: number;
  lexical_resource?: number;
  grammatical_accuracy?: number;
  overall?: number;
}

@Schema({
  collection: 'writing_ai_evaluations',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class WritingAiEvaluation {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'WritingSubmission', index: true, unique: true })
  submission_id: string;

  @Prop({ required: true })
  overall_feedback: string;

  @Prop({ required: false })
  overall_strengths?: string;

  @Prop({ required: false })
  overall_weaknesses?: string;

  @Prop({ required: false })
  recommended_level?: string;

  @Prop({ type: Object, default: {} })
  scores: WritingCriteriaScores;

  @Prop({ required: false })
  task_achievement_feedback?: string;

  @Prop({ required: false })
  coherence_feedback?: string;

  @Prop({ required: false })
  lexical_resource_feedback?: string;

  @Prop({ required: false })
  grammatical_accuracy_feedback?: string;

  @Prop({ type: [Object], default: [] })
  errors: WritingErrorItem[];

  @Prop({ type: Object, default: {} })
  vocabulary_analysis: Record<string, unknown>;

  @Prop({ type: Object, default: {} })
  grammar_analysis: Record<string, unknown>;

  @Prop({ required: false })
  suggested_version?: string;

  @Prop({ type: [String], default: [] })
  improvement_tips: string[];

  @Prop({ required: false, default: 'GPT-4o' })
  ai_model?: string;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const WritingAiEvaluationSchema = SchemaFactory.createForClass(WritingAiEvaluation);
WritingAiEvaluationSchema.plugin(softDeletePlugin);
