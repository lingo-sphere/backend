/**
 * @file toeic-writing.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể toeic-writing
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type ToeicWritingQuestionDocument = ToeicWritingQuestion & Document;
export type ToeicWritingQuestionModel = SoftDeleteModel<ToeicWritingQuestionDocument>;
export type ToeicWritingAnswerDocument = ToeicWritingAnswer & Document;
export type ToeicWritingAnswerModel = SoftDeleteModel<ToeicWritingAnswerDocument>;

@Schema({
  collection: 'toeic_writing_questions',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class ToeicWritingQuestion {
  @Prop({ required: false, type: MongooseSchema.Types.ObjectId, ref: 'ToeicPart', index: true })
  part_id: string;

  @Prop({ required: true, default: 'WRITE_ESSAY' })
  question_type: string;

  @Prop({ required: true })
  prompt_en: string;

  @Prop({ required: false })
  prompt_vi: string;

  @Prop({ required: false })
  instructions_en: string;

  @Prop({ required: false })
  reference_image_id: string;

  @Prop({ default: 150 })
  min_words: number;

  @Prop({ default: 300 })
  max_words: number;

  @Prop({ type: [String], default: [] })
  expected_keywords: string[];

  @Prop({ type: Object, default: {} })
  rubric: Record<string, any>;

  @Prop({ required: true, default: 'PUBLISHED', index: true })
  status: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}
export const ToeicWritingQuestionSchema = SchemaFactory.createForClass(ToeicWritingQuestion);
ToeicWritingQuestionSchema.plugin(softDeletePlugin);

@Schema({
  collection: 'toeic_writing_answers',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class ToeicWritingAnswer {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'ExamAttempt', index: true })
  attempt_id: string;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'ToeicWritingQuestion', index: true })
  question_id: string;

  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true })
  content: string;

  @Prop({ default: 0 })
  word_count: number;

  @Prop({ required: false })
  ai_evaluation_id: string;

  @Prop({ default: 0 })
  overall_score: number;

  @Prop({ default: 0 })
  task_achievement_score: number;

  @Prop({ default: 0 })
  coherence_score: number;

  @Prop({ default: 0 })
  lexical_resource_score: number;

  @Prop({ default: 0 })
  grammatical_accuracy_score: number;

  @Prop({ default: 'PENDING', index: true })
  status: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}
export const ToeicWritingAnswerSchema = SchemaFactory.createForClass(ToeicWritingAnswer);
ToeicWritingAnswerSchema.plugin(softDeletePlugin);
