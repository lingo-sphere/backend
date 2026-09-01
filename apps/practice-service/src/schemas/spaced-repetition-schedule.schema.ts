/**
 * @file spaced-repetition-schedule.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể spaced-repetition-schedule
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type SpacedRepetitionScheduleDocument = SpacedRepetitionSchedule & Document;
export type SpacedRepetitionScheduleModel = SoftDeleteModel<SpacedRepetitionScheduleDocument>;

export enum SrsContentType {
  VOCABULARY = 'VOCABULARY',
  GRAMMAR = 'GRAMMAR',
  IPA = 'IPA',
}

export enum SrsDueType {
  NEW = 'NEW',
  LEARNING = 'LEARNING',
  REVIEW = 'REVIEW',
  RELEARNING = 'RELEARNING',
}

@Schema({
  collection: 'spaced_repetition_schedule',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class SpacedRepetitionSchedule {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, enum: SrsContentType, default: SrsContentType.VOCABULARY, index: true })
  content_type: string;

  @Prop({ required: true, index: true })
  content_id: string;

  @Prop({ required: false, index: true })
  deck_id?: string;

  @Prop({ default: 0 })
  meaning_index: number;

  @Prop({ required: true, index: true })
  due_at: Date;

  @Prop({ required: true, enum: SrsDueType, default: SrsDueType.NEW, index: true })
  due_type: string;

  @Prop({ default: 1 })
  interval_days: number;

  @Prop({ default: 0 })
  repetitions: number;

  @Prop({ default: 2.5 })
  ease_factor: number;

  @Prop({ default: 0 })
  lapses: number;

  @Prop({ default: 0 })
  priority: number;

  @Prop({ default: 1 })
  estimated_minutes: number;

  @Prop({ required: true, default: 'PENDING', index: true })
  status: string;

  @Prop({ required: false })
  completed_at?: Date;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const SpacedRepetitionScheduleSchema = SchemaFactory.createForClass(SpacedRepetitionSchedule);
SpacedRepetitionScheduleSchema.plugin(softDeletePlugin);
SpacedRepetitionScheduleSchema.index({ user_id: 1, due_at: 1 });
SpacedRepetitionScheduleSchema.index({ user_id: 1, status: 1 });
SpacedRepetitionScheduleSchema.index({ user_id: 1, content_type: 1, content_id: 1 });
