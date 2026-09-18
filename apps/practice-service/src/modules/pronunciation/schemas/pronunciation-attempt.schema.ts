/**
 * @file pronunciation-attempt.schema.ts
 * @description Schema kết quả bài tập phát âm
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';
import { PronunciationAttemptStatus } from '../../common/enums';

export type PronunciationAttemptDocument = PronunciationAttempt & Document;
export type PronunciationAttemptModel = SoftDeleteModel<PronunciationAttemptDocument>;

export interface PhonemeAccuracy {
  phoneme: string;
  expected: string;
  actual: string;
  is_correct: boolean;
}

export interface PronunciationAiEvaluation {
  pronunciation_score: number;
  rhythm_score: number;
  intonation_score: number;
  clarity_score: number;
  overall_score: number;
  feedback: string;
  phoneme_accuracy?: PhonemeAccuracy[];
  issues_detected?: string[];
  improvement_tips?: string[];
}

export interface PronunciationClassificationSnapshot {
  exercise_type: string;
  phonetics_knowledge_id?: string;
  target_phonemes: string[];
  context_id?: string;
  cefr_level?: string;
}

@Schema({ collection: 'pronunciation_attempts', timestamps: { createdAt: 'created_at', updatedAt: false } })
export class PronunciationAttempt {
  @Prop({ required: true, index: true }) user_id: string;
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'PronunciationExercise', index: true }) exercise_id: string;
  @Prop({ required: false, type: MongooseSchema.Types.ObjectId, ref: 'PracticeSession' }) session_id?: string;
  @Prop({ required: true, default: 'PRONUNCIATION' }) domain: string;
  @Prop({ required: false }) recording_media_id?: string;
  @Prop({ default: 0 }) recording_duration_seconds: number;
  @Prop({ required: false }) user_transcription?: string;
  @Prop({ default: 0 }) transcription_confidence?: number;
  @Prop({ type: Object, default: {} }) ai_evaluation?: PronunciationAiEvaluation;
  @Prop({ default: 0 }) pronunciation_score: number;
  @Prop({ default: 0 }) rhythm_score: number;
  @Prop({ default: 0 }) intonation_score: number;
  @Prop({ default: 0 }) clarity_score: number;
  @Prop({ default: 0 }) overall_score: number;
  @Prop({ required: false }) target_ipa?: string;
  @Prop({ default: 0 }) ipa_accuracy_percentage?: number;
  @Prop({ required: false }) target_stress?: string;
  @Prop({ default: 0 }) stress_accuracy_percentage?: number;
  @Prop({ required: false }) user_guess?: string;
  @Prop({ default: false }) is_transcription_correct?: boolean;
  @Prop({ required: false }) user_selected_option?: string;
  @Prop({ default: false }) is_minimal_pair_correct?: boolean;
  @Prop({ default: 0 }) preparation_time_seconds: number;
  @Prop({ default: 0 }) recording_time_seconds: number;
  @Prop({ default: 1 }) attempt_number: number;
  @Prop({ default: true, index: true }) is_best_attempt: boolean;
  @Prop({ type: Object, default: null }) classification_snapshot?: PronunciationClassificationSnapshot | null;
  @Prop({ required: true, default: PronunciationAttemptStatus.IN_PROGRESS, index: true }) status: string;
  @Prop({ required: false }) started_at?: Date;
  @Prop({ required: false }) completed_at?: Date;
  @Prop({ default: false }) isDeleted?: boolean;
}

export const PronunciationAttemptSchema = SchemaFactory.createForClass(PronunciationAttempt);
PronunciationAttemptSchema.plugin(softDeletePlugin);
PronunciationAttemptSchema.index({ user_id: 1, exercise_id: 1 });
PronunciationAttemptSchema.index({ user_id: 1, completed_at: -1 });
PronunciationAttemptSchema.index({ 'classification_snapshot.phonetics_knowledge_id': 1 });
PronunciationAttemptSchema.index({ exercise_id: 1, status: 1 });
