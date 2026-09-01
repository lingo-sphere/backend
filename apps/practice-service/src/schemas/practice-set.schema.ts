/**
 * @file practice-set.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể practice-set
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type PracticeSetDocument = PracticeSet & Document;
export type PracticeSetModel = SoftDeleteModel<PracticeSetDocument>;

export enum PracticeDomain {
  GENERAL = 'GENERAL',
  LISTENING = 'LISTENING',
  READING = 'READING',
  SPEAKING = 'SPEAKING',
  WRITING = 'WRITING',
  GRAMMAR = 'GRAMMAR',
  VOCABULARY = 'VOCABULARY',
}

@Schema({
  collection: 'practice_sets',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class PracticeSet {
  @Prop({ required: true })
  name: string;

  @Prop({ required: false })
  name_vi?: string;

  @Prop({ required: false })
  description?: string;

  @Prop({ required: false })
  description_vi?: string;

  @Prop({ required: true, default: 'GENERAL' })
  set_type: string;

  @Prop({ required: true, enum: PracticeDomain, default: PracticeDomain.GENERAL, index: true })
  domain: string;

  @Prop({ required: false, index: true })
  creator_id?: string;

  @Prop({ required: false, default: 'SYSTEM' })
  creator_type?: string;

  @Prop({ required: false })
  toeic_skill?: string;

  @Prop({ type: Object, default: {} })
  settings: Record<string, any>;

  @Prop({ default: 0 })
  total_questions: number;

  @Prop({ default: 0 })
  total_attempts: number;

  @Prop({ default: 0 })
  avg_score: number;

  @Prop({ required: false, default: 'MEDIUM' })
  difficulty_level?: string;

  @Prop({ required: false, default: 'B1' })
  cefr_level?: string;

  @Prop({ required: false, default: 15 })
  estimated_minutes?: number;

  @Prop({ required: true, default: 'PUBLISHED', index: true })
  visibility: string;

  @Prop({ type: [String], default: [] })
  tags: string[];

  @Prop({ type: [String], default: [] })
  tags_vi: string[];

  @Prop({ default: false })
  is_featured: boolean;

  @Prop({ default: false })
  is_premium: boolean;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const PracticeSetSchema = SchemaFactory.createForClass(PracticeSet);
PracticeSetSchema.plugin(softDeletePlugin);
PracticeSetSchema.index({ domain: 1, visibility: 1 });
PracticeSetSchema.index({ creator_id: 1, visibility: 1 });
