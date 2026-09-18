/**
 * @file practice-context-path.schema.ts
 * @description Schema Mongoose định nghĩa learning path dựa trên context
 * @purpose Lưu trữ lộ trình học tập theo context
 *
 * Ví dụ:
 * "Everyday Shopping"
 * ├── Step 1: Shopping Basics (context: SHOPPING)
 * ├── Step 2: At Clothing Store (context: SHOPPING > CLOTHING_STORE)
 * ├── Step 3: Asking About Size (context: SHOPPING > CLOTHING_STORE > ASK_SIZE)
 * └── Step 4: Return & Refund (context: SHOPPING > CLOTHING_STORE > RETURN_REFUND)
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type PracticeContextPathDocument = PracticeContextPath & Document;
export type PracticeContextPathModel = SoftDeleteModel<PracticeContextPathDocument>;

export interface ContextPathStep {
  step_order: number;
  context_id: string;
  context_path: string[];
  context_name: string;
  context_name_vi?: string;
  recommended_domains: string[];
  exercise_types: string[];
  required_exercises: number;
  difficulty?: string;
  minimum_score: number;
  description?: string;
  estimated_minutes?: number;
}

@Schema({
  collection: 'practice_context_paths',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class PracticeContextPath {
  // Identification
  @Prop({ required: true })
  name: string;

  @Prop({ required: false })
  name_vi?: string;

  @Prop({ required: false })
  description?: string;

  @Prop({ required: false })
  description_vi?: string;

  // Path Structure
  @Prop({ type: [Object], default: [] })
  steps: ContextPathStep[];

  @Prop({ required: false, default: 0 })
  total_steps: number;

  @Prop({ required: false, default: 0 })
  estimated_minutes: number;

  // Target
  @Prop({ required: false })
  cefr_level?: string;

  @Prop({ required: false, default: 'B1' })
  target_level?: string;

  // Entry context (optional - for recommended paths)
  @Prop({ required: false })
  entry_context_id?: string;

  @Prop({ type: [String], default: [] })
  entry_context_path: string[];

  // Path type
  @Prop({ required: false, default: 'CONTEXT_BASED' })
  path_type: string;

  // Statistics
  @Prop({ default: 0 })
  usage_count: number;

  @Prop({ default: 0 })
  completion_count: number;

  @Prop({ default: 0 })
  avg_score: number;

  @Prop({ default: 0 })
  avg_completion_time_days: number;

  // Status
  @Prop({ required: true, default: 'PUBLISHED', index: true })
  status: string;

  @Prop({ default: false })
  is_featured: boolean;

  @Prop({ default: false })
  is_premium: boolean;

  @Prop({ required: false })
  creator_id?: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const PracticeContextPathSchema = SchemaFactory.createForClass(PracticeContextPath);
PracticeContextPathSchema.plugin(softDeletePlugin);

// Indexes
PracticeContextPathSchema.index({ status: 1, is_featured: 1 });
PracticeContextPathSchema.index({ cefr_level: 1, target_level: 1 });
PracticeContextPathSchema.index({ entry_context_id: 1 });
