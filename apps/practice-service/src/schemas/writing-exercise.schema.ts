/**
 * @file writing-exercise.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể writing-exercise
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type WritingExerciseDocument = WritingExercise & Document;
export type WritingExerciseModel = SoftDeleteModel<WritingExerciseDocument>;

export enum WritingExerciseType {
  SENTENCE_ARRANGEMENT = 'SENTENCE_ARRANGEMENT',
  SENTENCE_COMPLETION = 'SENTENCE_COMPLETION',
  PARAPHRASING = 'PARAPHRASING',
  KEYWORD_WRITING = 'KEYWORD_WRITING',
  TOPIC_WRITING = 'TOPIC_WRITING',
  DIARY = 'DIARY',
}

export enum WritingLevel {
  BASIC = 'BASIC',
  INTERMEDIATE = 'INTERMEDIATE',
  ADVANCED = 'ADVANCED',
}

@Schema({
  collection: 'writing_exercises',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class WritingExercise {
  @Prop({ required: true })
  title: string;

  @Prop({ required: false })
  title_vi?: string;

  @Prop({ required: false })
  description?: string;

  @Prop({ required: false })
  description_vi?: string;

  @Prop({ required: true, default: 'WRITING', index: true })
  domain: string;

  @Prop({ required: false, index: true })
  toeic_part?: number;

  @Prop({ required: true, enum: WritingExerciseType, default: WritingExerciseType.TOPIC_WRITING, index: true })
  exercise_type: string;

  @Prop({ required: true, enum: WritingLevel, default: WritingLevel.INTERMEDIATE, index: true })
  writing_level: string;

  @Prop({ required: true })
  prompt_en: string;

  @Prop({ required: false })
  prompt_vi?: string;

  @Prop({ required: false })
  instructions?: string;

  @Prop({ required: false })
  reference_media_id?: string;

  @Prop({ type: [String], default: [] })
  target_lexical_item_ids: string[];

  @Prop({ type: [String], default: [] })
  target_grammar_point_ids: string[];

  @Prop({ required: false })
  expected_answer?: string;

  @Prop({ type: [String], default: [] })
  alternative_answers: string[];

  @Prop({ type: [String], default: [] })
  keywords: string[];

  @Prop({ type: Object, default: {} })
  rubric: Record<string, any>;

  @Prop({ type: [String], default: [] })
  ai_hints: string[];

  @Prop({ required: false, default: 20 })
  min_words?: number;

  @Prop({ required: false, default: 300 })
  max_words?: number;

  @Prop({ required: false, index: true })
  topic_id?: string;

  @Prop({ required: false, default: 'MEDIUM' })
  difficulty_level?: string;

  @Prop({ required: false, default: 'B1' })
  cefr_level?: string;

  @Prop({ required: false, default: 15 })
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

export const WritingExerciseSchema = SchemaFactory.createForClass(WritingExercise);
WritingExerciseSchema.plugin(softDeletePlugin);
WritingExerciseSchema.index({ exercise_type: 1, writing_level: 1, status: 1 });
