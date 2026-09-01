/**
 * @file practice-attempt.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể practice-attempt
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type PracticeAttemptDocument = PracticeAttempt & Document;
export type PracticeAttemptModel = SoftDeleteModel<PracticeAttemptDocument>;

@Schema({
  collection: 'practice_attempts',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class PracticeAttempt {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'PracticeSession', index: true })
  session_id: string;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'PracticeQuestion', index: true })
  question_id: string;

  @Prop({ required: false, type: MongooseSchema.Types.ObjectId, ref: 'PracticeSet', index: true })
  practice_set_id?: string;

  @Prop({ required: true })
  user_answer: string;

  @Prop({ required: true, index: true })
  is_correct: boolean;

  @Prop({ required: false, default: 1 })
  question_order: number;

  @Prop({ required: false, default: 0 })
  time_spent_seconds: number;

  @Prop({ default: 1 })
  attempt_number: number;

  @Prop({ default: 0 })
  hints_used: number;

  @Prop({ default: false })
  was_skipped: boolean;

  @Prop({ type: Object, default: {} })
  ai_feedback?: Record<string, any>;

  @Prop({ required: false, default: 3 })
  confidence_level?: number;

  @Prop({ required: true, default: 'GRAMMAR' })
  domain: string;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const PracticeAttemptSchema = SchemaFactory.createForClass(PracticeAttempt);
PracticeAttemptSchema.plugin(softDeletePlugin);
PracticeAttemptSchema.index({ user_id: 1, session_id: 1 });
