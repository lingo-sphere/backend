/**
 * @file practice-session.schema.ts
 * @description Schema phiên làm bài luyện tập
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';
import { PracticeMode, SessionStatus } from '../../common/enums';

export type PracticeSessionDocument = PracticeSession & Document;
export type PracticeSessionModel = SoftDeleteModel<PracticeSessionDocument>;

@Schema({ collection: 'practice_sessions', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } })
export class PracticeSession {
  @Prop({ required: true, index: true }) user_id: string;
  @Prop({ required: true, default: PracticeMode.RANDOM, index: true }) practice_mode: string;
  @Prop({ required: true, default: 'GRAMMAR', index: true }) domain: string;
  @Prop({ required: false, index: true }) exercise_type?: string;
  @Prop({ required: false, index: true }) context_id?: string;
  @Prop({ type: [String], default: [] }) context_path: string[];
  @Prop({ required: false, index: true }) grammar_knowledge_id?: string;
  @Prop({ required: false, index: true }) cefr_level?: string;
  @Prop({ required: false }) deck_id?: string;
  @Prop({ type: [String], default: [] }) question_ids: string[];
  @Prop({ default: 0 }) total_questions: number;
  @Prop({ default: 0 }) answered_questions: number;
  @Prop({ default: 0 }) correct_answers: number;
  @Prop({ default: 0 }) score_percent: number;
  @Prop({ default: 0 }) time_spent_seconds: number;
  @Prop({ default: 0 }) xp_earned: number;
  @Prop({ required: false }) started_at?: Date;
  @Prop({ required: false }) completed_at?: Date;
  @Prop({ required: true, default: SessionStatus.IN_PROGRESS, index: true }) status: string;
  @Prop({ default: false }) isDeleted?: boolean;
  @Prop({ required: false }) deletedAt?: Date;
}

export const PracticeSessionSchema = SchemaFactory.createForClass(PracticeSession);
PracticeSessionSchema.plugin(softDeletePlugin);
PracticeSessionSchema.index({ user_id: 1, status: 1 });
PracticeSessionSchema.index({ user_id: 1, domain: 1, created_at: -1 });
PracticeSessionSchema.index({ practice_mode: 1, status: 1 });
PracticeSessionSchema.index({ context_id: 1, status: 1 });
