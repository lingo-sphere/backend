/**
 * @file speaking-attempt.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể speaking-attempt
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type SpeakingAttemptDocument = SpeakingAttempt & Document;
export type SpeakingAttemptModel = SoftDeleteModel<SpeakingAttemptDocument>;

@Schema({
  collection: 'speaking_attempts',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class SpeakingAttempt {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'SpeakingExercise', index: true })
  exercise_id: string;

  @Prop({ required: false, type: MongooseSchema.Types.ObjectId, ref: 'PracticeSession' })
  session_id?: string;

  @Prop({ required: false, index: true })
  recording_media_id?: string;

  @Prop({ required: false, default: 0 })
  recording_duration_seconds: number;

  @Prop({ required: false })
  transcription?: string;

  @Prop({ required: false, default: 0 })
  transcription_confidence?: number;

  @Prop({ type: Object, default: {} })
  ai_evaluation: Record<string, any>;

  @Prop({ default: 0 })
  pronunciation_score: number;

  @Prop({ default: 0 })
  fluency_score: number;

  @Prop({ default: 0 })
  grammar_score: number;

  @Prop({ default: 0 })
  vocabulary_score: number;

  @Prop({ default: 0 })
  coherence_score: number;

  @Prop({ default: 0 })
  content_score: number;

  @Prop({ default: 0 })
  overall_score: number;

  @Prop({ default: 0 })
  preparation_time_seconds: number;

  @Prop({ default: 0 })
  speaking_time_seconds: number;

  @Prop({ default: 1 })
  attempt_number: number;

  @Prop({ default: true, index: true })
  is_best_attempt: boolean;

  @Prop({ required: true, default: 'SPEAKING' })
  domain: string;

  @Prop({ required: true, default: 'COMPLETED', index: true })
  status: string;

  @Prop({ default: () => new Date() })
  completed_at: Date;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const SpeakingAttemptSchema = SchemaFactory.createForClass(SpeakingAttempt);
SpeakingAttemptSchema.plugin(softDeletePlugin);
SpeakingAttemptSchema.index({ user_id: 1, exercise_id: 1 });
