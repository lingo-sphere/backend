/**
 * @file listening-exercise.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể listening-exercise
 * Practice Service V2 - Context-Based Learning
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type ListeningExerciseDocument = ListeningExercise & Document;
export type ListeningExerciseModel = SoftDeleteModel<ListeningExerciseDocument>;

@Schema({
  collection: 'listening_exercises',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class ListeningExercise {
  @Prop({ required: true })
  title: string;

  @Prop({ required: false })
  title_vi?: string;

  @Prop({ required: false })
  description?: string;

  @Prop({ required: false })
  description_vi?: string;

  @Prop({ required: true, default: 'LISTENING', index: true })
  domain: string;

  @Prop({ required: false, index: true })
  exercise_type?: string;

  @Prop({ required: true, index: true })
  media_id: string;

  @Prop({ required: true, default: 'AUDIO' })
  media_type: string;

  @Prop({ required: false, default: 0 })
  duration_seconds: number;

  @Prop({ required: false })
  transcript?: string;

  // Context (NEW)
  @Prop({ required: false, index: true })
  context_id?: string;

  @Prop({ type: [String], default: [] })
  context_path: string[];

  // Knowledge targets (NEW)
  @Prop({ type: [String], default: [] })
  target_lexical_item_ids: string[];

  @Prop({ type: [String], default: [] })
  target_grammar_knowledge_ids: string[];

  @Prop({ type: [String], default: [] })
  target_phonetics_knowledge_ids: string[];

  // Difficulty
  @Prop({ required: false, default: 'MEDIUM', index: true })
  difficulty_level?: string;

  @Prop({ required: false, default: 'B1' })
  cefr_level?: string;

  // Settings
  @Prop({ type: Object, default: {} })
  settings: Record<string, any>;

  // Statistics
  @Prop({ default: 0 })
  total_attempts: number;

  @Prop({ default: 0 })
  avg_score: number;

  // Status
  @Prop({ required: true, default: 'PUBLISHED', index: true })
  status: string;

  @Prop({ required: false })
  creator_id?: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const ListeningExerciseSchema = SchemaFactory.createForClass(ListeningExercise);
ListeningExerciseSchema.plugin(softDeletePlugin);

// Indexes
ListeningExerciseSchema.index({ domain: 1, exercise_type: 1, difficulty_level: 1, status: 1 });
ListeningExerciseSchema.index({ context_id: 1, status: 1 });
ListeningExerciseSchema.index({ cefr_level: 1, difficulty_level: 1 });

// NOTE: Removed toeic_part - not part of Practice Service
// NOTE: Removed topic_id - replaced by context_id
