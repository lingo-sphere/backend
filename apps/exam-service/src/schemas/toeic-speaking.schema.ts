/**
 * @file toeic-speaking.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể toeic-speaking
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type ToeicSpeakingQuestionDocument = ToeicSpeakingQuestion & Document;
export type ToeicSpeakingQuestionModel = SoftDeleteModel<ToeicSpeakingQuestionDocument>;
export type ToeicSpeakingAnswerDocument = ToeicSpeakingAnswer & Document;
export type ToeicSpeakingAnswerModel = SoftDeleteModel<ToeicSpeakingAnswerDocument>;

@Schema({
  collection: 'toeic_speaking_questions',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class ToeicSpeakingQuestion {
  @Prop({ required: false, type: MongooseSchema.Types.ObjectId, ref: 'ToeicPart', index: true })
  part_id: string;

  @Prop({ required: true, default: 'READ_ALOUD' })
  question_type: string;

  @Prop({ required: true })
  prompt_text_en: string;

  @Prop({ required: false })
  prompt_text_vi: string;

  @Prop({ required: false })
  reference_text: string;

  @Prop({ required: false })
  reference_audio_id: string;

  @Prop({ type: [String], default: [] })
  expected_keywords: string[];

  @Prop({ type: Object, default: {} })
  rubric: Record<string, any>;

  @Prop({ default: 100 })
  max_score: number;

  @Prop({ default: 45 })
  preparation_time_seconds: number;

  @Prop({ default: 45 })
  response_time_seconds: number;

  @Prop({ required: false, default: 'MEDIUM' })
  difficulty_level: string;

  @Prop({ required: true, default: 'PUBLISHED', index: true })
  status: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}
export const ToeicSpeakingQuestionSchema = SchemaFactory.createForClass(ToeicSpeakingQuestion);
ToeicSpeakingQuestionSchema.plugin(softDeletePlugin);

@Schema({
  collection: 'toeic_speaking_answers',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class ToeicSpeakingAnswer {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'ExamAttempt', index: true })
  attempt_id: string;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'ToeicSpeakingQuestion', index: true })
  question_id: string;

  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: false })
  recording_media_id: string;

  @Prop({ required: false })
  transcription: string;

  @Prop({ required: false })
  ai_evaluation_id: string;

  @Prop({ default: 0 })
  overall_score: number;

  @Prop({ default: 0 })
  pronunciation_score: number;

  @Prop({ default: 0 })
  fluency_score: number;

  @Prop({ default: 'PENDING', index: true })
  status: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}
export const ToeicSpeakingAnswerSchema = SchemaFactory.createForClass(ToeicSpeakingAnswer);
ToeicSpeakingAnswerSchema.plugin(softDeletePlugin);
