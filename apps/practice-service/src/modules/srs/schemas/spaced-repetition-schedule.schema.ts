/**
 * @file spaced-repetition-schedule.schema.ts
 * @description Schema lịch ôn tập cách quãng (Spaced Repetition)
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';
import { SrsContentType, SrsDueType } from '../../common/enums';

// Re-export enums for use in other modules
export { SrsContentType, SrsDueType };

export type SpacedRepetitionScheduleDocument = SpacedRepetitionSchedule & Document;
export type SpacedRepetitionScheduleModel = SoftDeleteModel<SpacedRepetitionScheduleDocument>;

export interface SrsClassificationSnapshot {
  domain: string;
  content_type: string;
  context_id?: string;
  context_path: string[];
  grammar_knowledge_id?: string;
  phonetics_knowledge_id?: string;
  cefr_level?: string;
  source_type?: string;
  source_id?: string;
}

@Schema({ collection: 'spaced_repetition_schedule', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } })
export class SpacedRepetitionSchedule {
  @Prop({ type: Object, required: false }) writing?: Record<string, any>;
  @Prop({ required: true, index: true }) user_id: string;
  @Prop({ required: true, enum: SrsContentType, default: SrsContentType.VOCABULARY, index: true }) content_type: string;
  @Prop({ required: true, index: true }) content_id: string;
  @Prop({ required: false, index: true }) deck_id?: string;
  @Prop({ required: false, index: true }) context_id?: string;
  @Prop({ type: [String], default: [] }) context_path: string[];
  @Prop({ required: false, index: true }) grammar_knowledge_id?: string;
  @Prop({ required: false, index: true }) phonetics_knowledge_id?: string;
  @Prop({ required: false }) vocabulary_id?: string;
  @Prop({ required: false }) question_id?: string;
  @Prop({ required: false }) mistake_id?: string;
  @Prop({ default: 0 }) meaning_index: number;
  @Prop({ required: true, index: true }) due_at: Date;
  @Prop({ required: true, enum: SrsDueType, default: SrsDueType.NEW, index: true }) due_type: string;
  @Prop({ default: 0 }) interval_days: number;
  @Prop({ default: 0 }) repetitions: number;
  @Prop({ default: 2.5 }) ease_factor: number;
  @Prop({ default: 0 }) lapses: number;
  @Prop({ default: 0 }) priority: number;
  @Prop({ default: 1 }) estimated_minutes: number;
  @Prop({ default: 0 }) total_reviews: number;
  @Prop({ default: 0 }) correct_reviews: number;
  @Prop({ default: 0 }) last_interval_days: number;
  @Prop({ type: Object, default: null }) classification_snapshot?: SrsClassificationSnapshot | null;
  @Prop({ required: true, default: 'PENDING', index: true }) status: string;
  @Prop({ required: false }) completed_at?: Date;
  @Prop({ default: false }) isDeleted?: boolean;
  @Prop({ required: false }) deletedAt?: Date;
}

export const SpacedRepetitionScheduleSchema = SchemaFactory.createForClass(SpacedRepetitionSchedule);
SpacedRepetitionScheduleSchema.plugin(softDeletePlugin);
SpacedRepetitionScheduleSchema.index({ user_id: 1, due_at: 1 });
SpacedRepetitionScheduleSchema.index({ user_id: 1, status: 1 });
SpacedRepetitionScheduleSchema.index({ user_id: 1, status: 1, isDeleted: 1, due_at: 1, priority: -1 });
SpacedRepetitionScheduleSchema.index({ user_id: 1, content_type: 1, content_id: 1 });
SpacedRepetitionScheduleSchema.index({ user_id: 1, grammar_knowledge_id: 1 });
SpacedRepetitionScheduleSchema.index({ user_id: 1, phonetics_knowledge_id: 1 });
SpacedRepetitionScheduleSchema.index({ user_id: 1, context_id: 1 });
SpacedRepetitionScheduleSchema.index({ due_type: 1, status: 1 });

// Only evidence-managed Writing items participate; legacy/manual schedules are untouched.
SpacedRepetitionScheduleSchema.index({ user_id: 1, content_type: 1, content_id: 1 }, { unique: true, name: 'writing_target_unique', partialFilterExpression: { content_type: 'WRITING', writing: { $exists: true }, isDeleted: false } });
