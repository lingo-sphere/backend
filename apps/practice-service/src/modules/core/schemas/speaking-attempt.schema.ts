import { addPracticeReviewFields } from './practice-review.fields';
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

// Kết quả từng lượt hội thoại (cho dạng SHORT_DIALOGUE)
export interface DialogueTurnAttemptResult {
  turn_number: number;
  user_transcription?: string;
  recording_media_id?: string;
  recording_storage_key?: string;
  response_latency_seconds?: number; // Độ trễ phản xạ (tính từ khi Bot dứt lời)
  speaking_duration_seconds?: number; // Thời gian user thực tế phát âm
  silence_duration_seconds?: number;  // Thời gian im lặng ngập ngừng
  goal_accomplished?: 'YES' | 'PARTIAL' | 'NO'; // Mức độ đạt mục tiêu giao tiếp
  pronunciation_score?: number;
  accuracy_score?: number;
  turn_fluency_score?: number;
  turn_grammar_feedback?: string;
  better_alternative?: string;       // Gợi ý câu tự nhiên hơn nếu có vấn đề
  feedback?: string;
}

@Schema({
  collection: 'speaking_attempts',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class SpeakingAttempt {
  @Prop({ type: [Object], default: undefined }) recording_refs?: Record<string, any>[];
  @Prop() audio_deleted_at?: Date;
  @Prop()
  request_id?: string;

  @Prop()
  grading_version?: string;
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

  @Prop({ required: false })
  audio_url?: string; // Public / Stream URL trực tiếp từ Cloudflare R2

  @Prop({ required: false })
  recording_storage_key?: string; // Key lưu trữ: users/{userId}/speaking/recordings/...

  @Prop({ required: false, default: 0 })
  recording_duration_seconds: number;

  @Prop({ required: false })
  transcription?: string;

  @Prop({ required: false, default: 0 })
  transcription_confidence?: number;

  @Prop({ required: false, index: true })
  audio_retention_until?: Date; // 60 days for ordinary submitted recordings; baseline/best are protected.

  // AI Evaluation
  @Prop({ required: false, type: MongooseSchema.Types.ObjectId, ref: 'SpeakingAnalysis', index: true })
  analysis_id?: string;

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

  // Adaptability & Dialogue
  @Prop({ required: false, default: 'MEDIUM' })
  difficulty_chosen?: string; // EASY, MEDIUM, HARD (mức độ thời gian user chọn khi làm bài)

  @Prop({ type: [Object], default: [] })
  dialogue_turns_results?: DialogueTurnAttemptResult[];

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
addPracticeReviewFields(SpeakingAttemptSchema);
SpeakingAttemptSchema.plugin(softDeletePlugin);

// Indexes
SpeakingAttemptSchema.index({ user_id: 1, exercise_id: 1 });
SpeakingAttemptSchema.index({ user_id: 1, context_id: 1 });
SpeakingAttemptSchema.index({ user_id: 1, exercise_type: 1 });
SpeakingAttemptSchema.index({ classification_snapshot: 1 });
SpeakingAttemptSchema.index({ user_id: 1, request_id: 1 }, { unique: true, partialFilterExpression: { request_id: { $type: 'string' } } });
