/**
 * @file speaking-exercise.schema.ts
 * @description Schema bài tập nói
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';
import { SpeakingExerciseType } from '../../common/enums';

export type SpeakingExerciseDocument = SpeakingExercise & Document;
export type SpeakingExerciseModel = SoftDeleteModel<SpeakingExerciseDocument>;

@Schema({ collection: 'speaking_exercises', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } })
export class SpeakingExercise {
  @Prop({ required: true }) title: string;
  @Prop({ required: false }) title_vi?: string;
  @Prop({ required: false }) description?: string;
  @Prop({ required: false }) description_vi?: string;
  @Prop({ required: true, default: 'SPEAKING', index: true }) domain: string;
  @Prop({ required: true, enum: SpeakingExerciseType, default: SpeakingExerciseType.READ_ALOUD, index: true }) exercise_type: string;
  @Prop({ required: false, index: true }) context_id?: string;
  @Prop({ type: [String], default: [] }) context_path: string[];
  @Prop({ required: false }) prompt_text_en?: string;
  @Prop({ required: false }) prompt_text_vi?: string;
  @Prop({ required: false }) prompt_media_id?: string;
  @Prop({ required: false }) reference_media_id?: string;
  @Prop({ required: false }) source_text?: string;
  @Prop({ required: false }) source_text_vi?: string;
  @Prop({ type: [String], default: [] }) target_lexical_item_ids: string[];
  @Prop({ type: [String], default: [] }) target_phonetics_knowledge_ids: string[];
  @Prop({ type: [String], default: [] }) target_grammar_knowledge_ids: string[];
  @Prop({ type: [String], default: [] }) expected_keywords: string[];
  @Prop({ type: [String], default: [] }) expected_structure: string[];
  @Prop({ type: Object, default: {} }) rubric: { pronunciation?: number; fluency?: number; vocabulary?: number; grammar?: number; coherence?: number };
  @Prop({ default: 5 }) max_score: number;
  @Prop({ default: 30 }) preparation_time_seconds: number;
  @Prop({ default: 45 }) response_time_seconds: number;
  @Prop({ required: false, default: 'MEDIUM', index: true }) difficulty_level?: string;
  @Prop({ required: false, default: 'B1' }) cefr_level?: string;
  @Prop({ default: 5 }) estimated_minutes?: number;
  @Prop({ default: 0 }) total_attempts: number;
  @Prop({ default: 0 }) avg_score: number;
  @Prop({ required: true, default: 'PUBLISHED', index: true }) status: string;
  @Prop({ required: false }) creator_id?: string;
  @Prop({ default: false }) isDeleted?: boolean;
  @Prop({ required: false }) deletedAt?: Date;
}

export const SpeakingExerciseSchema = SchemaFactory.createForClass(SpeakingExercise);
SpeakingExerciseSchema.plugin(softDeletePlugin);
SpeakingExerciseSchema.index({ exercise_type: 1, status: 1 });
SpeakingExerciseSchema.index({ context_id: 1, status: 1 });
SpeakingExerciseSchema.index({ cefr_level: 1, difficulty_level: 1 });
