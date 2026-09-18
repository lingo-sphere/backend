/**
 * @file speaking-attempt.schema.ts
 * @description Schema Mongoose định nghĩa kết quả bài tập nói
 * Practice Service V2
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type SpeakingAttemptDocument = SpeakingAttempt & Document;
export type SpeakingAttemptModel = SoftDeleteModel<SpeakingAttemptDocument>;

// Classification Snapshot
export interface SpeakingClassificationSnapshot {
  exercise_type: string;
  context_path: string[];
  context_id?: string;
  target_phonetics_ids?: string[];
  target_grammar_ids?: string[];
  cefr_level?: string;
}

@Schema({
  collection: 'speaking_attempts',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class SpeakingAttempt {
  // Core
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'SpeakingExercise', index: true })
  exercise_id: string;

  @Prop({ required: false, type: MongooseSchema.Types.ObjectId, ref: 'PracticeSession' })
  session_id?: string;

  // Classification (NEW)
  @Prop({ required: false, index: true })
  exercise_type?: string;

  @Prop({ required: false, index: true })
  context_id?: string;

  @Prop({ type: Object, default: null })
  classification_snapshot?: SpeakingClassificationSnapshot | null;

  // Recording
  @Prop({ required: false, index: true })
  recording_media_id?: string;

  @Prop({ required: false, default: 0 })
  recording_duration_seconds: number;

  @Prop({ required: false })
  transcription?: string;

  @Prop({ required: false, default: 0 })
  transcription_confidence?: number;

  // AI Evaluation
  @Prop({ type: Object, default: {} })
  ai_evaluation: Record<string, any>;

  // Scores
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

  // Timing
  @Prop({ default: 0 })
  preparation_time_seconds: number;

  @Prop({ default: 0 })
  speaking_time_seconds: number;

  @Prop({ default: 1 })
  attempt_number: number;

  @Prop({ default: true, index: true })
  is_best_attempt: boolean;

  // Domain
  @Prop({ required: true, default: 'SPEAKING' })
  domain: string;

  // Status
  @Prop({ required: true, default: 'COMPLETED', index: true })
  status: string;

  @Prop({ default: () => new Date() })
  completed_at: Date;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const SpeakingAttemptSchema = SchemaFactory.createForClass(SpeakingAttempt);
SpeakingAttemptSchema.plugin(softDeletePlugin);

// Indexes
SpeakingAttemptSchema.index({ user_id: 1, exercise_id: 1 });
SpeakingAttemptSchema.index({ user_id: 1, context_id: 1 });
SpeakingAttemptSchema.index({ user_id: 1, exercise_type: 1 });
SpeakingAttemptSchema.index({ classification_snapshot: 1 });
