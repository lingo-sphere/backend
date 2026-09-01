/**
 * @file speaking-exercise.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể speaking-exercise
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type SpeakingExerciseDocument = SpeakingExercise & Document;
export type SpeakingExerciseModel = SoftDeleteModel<SpeakingExerciseDocument>;

export enum SpeakingExerciseType {
  TOPIC = 'TOPIC',
  RESPOND_SITUATION = 'RESPOND_SITUATION',
  PRONUNCIATION = 'PRONUNCIATION',
  READ_ALOUD = 'READ_ALOUD',
  SHADOWING = 'SHADOWING',
}

@Schema({
  collection: 'speaking_exercises',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class SpeakingExercise {
  @Prop({ required: true })
  title: string;

  @Prop({ required: false })
  title_vi?: string;

  @Prop({ required: false })
  description?: string;

  @Prop({ required: false })
  description_vi?: string;

  @Prop({ required: true, default: 'SPEAKING', index: true })
  domain: string;

  @Prop({ required: false, index: true })
  toeic_part?: number;

  @Prop({ required: true, enum: SpeakingExerciseType, default: SpeakingExerciseType.READ_ALOUD, index: true })
  exercise_type: string;

  @Prop({ required: false })
  prompt_text_en?: string;

  @Prop({ required: false })
  prompt_text_vi?: string;

  @Prop({ required: false })
  prompt_media_id?: string;

  @Prop({ required: false })
  reference_media_id?: string;

  @Prop({ required: false })
  source_text?: string;

  @Prop({ required: false })
  source_text_vi?: string;

  @Prop({ type: [String], default: [] })
  target_lexical_item_ids: string[];

  @Prop({ type: [String], default: [] })
  target_ipa_symbol_ids: string[];

  @Prop({ type: [String], default: [] })
  target_grammar_point_ids: string[];

  @Prop({ type: [String], default: [] })
  expected_keywords: string[];

  @Prop({ type: [String], default: [] })
  expected_structure: string[];

  @Prop({ type: Object, default: {} })
  rubric: Record<string, any>;

  @Prop({ default: 5 })
  max_score: number;

  @Prop({ default: 30 })
  preparation_time_seconds: number;

  @Prop({ default: 45 })
  response_time_seconds: number;

  @Prop({ required: false, index: true })
  topic_id?: string;

  @Prop({ required: false, default: 'MEDIUM' })
  difficulty_level?: string;

  @Prop({ required: false, default: 'B1' })
  cefr_level?: string;

  @Prop({ required: false, default: 5 })
  estimated_minutes?: number;

  @Prop({ required: true, default: 'PUBLISHED', index: true })
  status: string;

  @Prop({ required: false })
  created_by?: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const SpeakingExerciseSchema = SchemaFactory.createForClass(SpeakingExercise);
SpeakingExerciseSchema.plugin(softDeletePlugin);
SpeakingExerciseSchema.index({ exercise_type: 1, status: 1 });
