/**
 * @file writing-exercise.schema.ts
 * @description Schema bài tập viết
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';
import { WritingExerciseType } from '../../common/enums';

export type WritingExerciseDocument = WritingExercise & Document;
export type WritingExerciseModel = SoftDeleteModel<WritingExerciseDocument>;

@Schema({ collection: 'writing_exercises', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } })
export class WritingExercise {
  @Prop({ required: true }) title: string;
  @Prop({ required: false }) title_vi?: string;
  @Prop({ required: false }) description?: string;
  @Prop({ required: false }) description_vi?: string;
  @Prop({ required: true, default: 'WRITING', index: true }) domain: string;
  @Prop({ required: true, enum: WritingExerciseType, default: WritingExerciseType.SENTENCE_COMPLETION, index: true }) exercise_type: string;
  @Prop({ required: false, index: true }) context_id?: string;
  @Prop({ type: [String], default: [] }) context_path: string[];
  @Prop({ required: false, index: true }) grammar_knowledge_id?: string;
  @Prop({ required: false }) instruction_en?: string;
  @Prop({ required: false }) instruction_vi?: string;
  @Prop({ required: false }) prompt_text?: string;
  @Prop({ required: false }) prompt_text_vi?: string;
  @Prop({ required: false }) prompt_image_id?: string;
  @Prop({ required: false }) source_text?: string;
  @Prop({ required: false }) source_text_vi?: string;
  @Prop({ type: [Object], default: [] }) word_pool?: string[];
  @Prop({ required: false }) word_pool_instruction?: string;
  @Prop({ required: false }) reference_answer?: string;
  @Prop({ type: [String], default: [] }) alternative_answers?: string[];
  @Prop({ type: [String], default: [] }) keywords?: string[];
  @Prop({ type: [String], default: [] }) target_grammar_structures?: string[];
  @Prop({ type: [Object], default: {} }) rubric?: {
    task_achievement?: number; vocabulary?: number; grammar?: number; coherence_cohesion?: number;
  };
  @Prop({ default: 0 }) min_words?: number;
  @Prop({ default: 0 }) max_words?: number;
  @Prop({ required: false, default: 'MEDIUM', index: true }) difficulty_level?: string;
  @Prop({ required: false, default: 'B1' }) cefr_level?: string;
  @Prop({ default: 0 }) total_attempts?: number;
  @Prop({ default: 0 }) avg_score?: number;
  @Prop({ required: true, default: 'PUBLISHED', index: true }) status: string;
  @Prop({ required: false }) creator_id?: string;
  @Prop({ default: false }) isDeleted?: boolean;
  @Prop({ required: false }) deletedAt?: Date;
}

export const WritingExerciseSchema = SchemaFactory.createForClass(WritingExercise);
WritingExerciseSchema.plugin(softDeletePlugin);
WritingExerciseSchema.index({ exercise_type: 1, status: 1 });
WritingExerciseSchema.index({ context_id: 1, status: 1 });
WritingExerciseSchema.index({ grammar_knowledge_id: 1, status: 1 });
WritingExerciseSchema.index({ cefr_level: 1, difficulty_level: 1 });
