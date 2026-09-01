/**
 * @file toeic-answer-analysis.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể toeic-answer-analysis
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type ToeicAnswerAnalysisDocument = ToeicAnswerAnalysis & Document;
export type ToeicAnswerAnalysisModel = SoftDeleteModel<ToeicAnswerAnalysisDocument>;

export enum MistakeType {
  GRAMMAR = 'GRAMMAR',
  VOCABULARY = 'VOCABULARY',
  LISTENING = 'LISTENING',
  READING = 'READING',
  INFERENCE = 'INFERENCE',
  DETAIL = 'DETAIL',
}

@Schema({
  collection: 'toeic_answer_analyses',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class ToeicAnswerAnalysis {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'ExamAttempt', index: true })
  attempt_id: string;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'ToeicQuestion', index: true })
  question_id: string;

  @Prop({ required: false, type: MongooseSchema.Types.ObjectId, ref: 'ExamAnswer' })
  answer_id: string;

  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, index: true })
  part_number: number;

  @Prop({ required: true, default: 'WHY_WRONG' })
  analysis_type: string;

  @Prop({ required: false })
  why_correct: string;

  @Prop({ required: false })
  why_user_wrong: string;

  @Prop({ required: true, enum: MistakeType, default: MistakeType.GRAMMAR, index: true })
  mistake_type: string;

  @Prop({ required: false })
  suggested_practice: string;

  @Prop({ default: 0.95 })
  ai_confidence: number;

  @Prop({ required: false })
  model_name: string;

  @Prop({ default: 'COMPLETED' })
  status: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const ToeicAnswerAnalysisSchema = SchemaFactory.createForClass(ToeicAnswerAnalysis);
ToeicAnswerAnalysisSchema.plugin(softDeletePlugin);
ToeicAnswerAnalysisSchema.index({ attempt_id: 1, question_id: 1 });
ToeicAnswerAnalysisSchema.index({ user_id: 1, mistake_type: 1 });
