/**
 * @file practice-session.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể practice-session
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type PracticeSessionDocument = PracticeSession & Document;
export type PracticeSessionModel = SoftDeleteModel<PracticeSessionDocument>;

@Schema({
  collection: 'practice_sessions',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class PracticeSession {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, default: 'GENERAL', index: true })
  session_type: string;

  @Prop({ required: true, default: 'GRAMMAR', index: true })
  domain: string;

  @Prop({ required: false })
  source?: string;

  @Prop({ required: false, index: true })
  source_id?: string;

  @Prop({ required: true, default: () => new Date() })
  started_at: Date;

  @Prop({ required: false })
  ended_at?: Date;

  @Prop({ required: false, default: 0 })
  duration_seconds: number;

  @Prop({ default: 0 })
  total_questions: number;

  @Prop({ default: 0 })
  correct_count: number;

  @Prop({ default: 0 })
  score_percent: number;

  @Prop({ required: false })
  device_type?: string;

  @Prop({ required: false })
  platform?: string;

  @Prop({ required: true, default: 'IN_PROGRESS', index: true })
  status: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const PracticeSessionSchema = SchemaFactory.createForClass(PracticeSession);
PracticeSessionSchema.plugin(softDeletePlugin);
PracticeSessionSchema.index({ user_id: 1, status: 1 });
PracticeSessionSchema.index({ user_id: 1, created_at: -1 });
