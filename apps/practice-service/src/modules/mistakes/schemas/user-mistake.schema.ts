/**
 * @file user-mistake.schema.ts
 * @description Schema lưu trữ câu sai của user
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';
import { MistakeSourceType, MistakeStatus } from '../../common/enums';

// Re-export MistakeStatus for use in other modules
export { MistakeStatus };

export type UserMistakeDocument = UserMistake & Document;
export type UserMistakeModel = SoftDeleteModel<UserMistakeDocument>;

export interface MistakeClassificationSnapshot {
  domain: string;
  question_type?: string;
  exercise_type?: string;
  context_path: string[];
  context_id?: string;
  grammar_knowledge_id?: string;
  grammar_structure?: string;
  cefr_level?: string;
  passage_id?: string;
  exercise_id?: string;
}

export interface MistakeOption {
  key: string;
  text: string;
}

@Schema({ collection: 'user_mistakes', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } })
export class UserMistake {
  @Prop({ required: true, index: true }) user_id: string;
  @Prop({ required: true, index: true }) question_id: string;
  @Prop({ required: true, enum: MistakeSourceType }) source_type: string;
  @Prop({ required: false }) source_id?: string;
  @Prop({ required: false }) source_title?: string;
  @Prop({ required: false }) source_question_id?: string;
  @Prop({ required: true }) question_text: string;
  @Prop({ required: false }) question_text_vi?: string;
  @Prop({ type: [Object], default: [] }) options: MistakeOption[];
  @Prop({ required: true }) user_answer: string;
  @Prop({ required: true }) correct_answer: string;
  @Prop({ required: false }) explanation?: string;
  @Prop({ required: false }) explanation_vi?: string;
  @Prop({ type: Object, required: true }) classification_snapshot: MistakeClassificationSnapshot;
  @Prop({ type: [String], default: [] }) topic_tags: string[];
  @Prop({ required: false }) topic_name_vi?: string;
  @Prop({ required: false }) difficulty_level?: string;
  @Prop({ required: false }) cefr_level?: string;
  @Prop({ required: false, index: true }) srs_schedule_id?: string;
  @Prop({ default: 0 }) total_practice_attempts: number;
  @Prop({ default: 0 }) consecutive_correct: number;
  @Prop({ default: 0 }) best_streak: number;
  @Prop({ required: true, default: MistakeStatus.NEED_PRACTICE, index: true }) status: string;
  @Prop({ required: false }) first_mistake_at?: Date;
  @Prop({ required: false, index: true }) last_reviewed_at?: Date;
  @Prop({ required: false, index: true }) next_due_at?: Date;
  @Prop({ default: 0 }) total_practice_correct: number;
  @Prop({ default: 0 }) accuracy_rate: number;
  @Prop({ default: false }) isDeleted?: boolean;
  @Prop({ required: false }) deletedAt?: Date;
}

export const UserMistakeSchema = SchemaFactory.createForClass(UserMistake);
UserMistakeSchema.plugin(softDeletePlugin);
UserMistakeSchema.index({ user_id: 1, status: 1 });
UserMistakeSchema.index({ user_id: 1, next_due_at: 1 });
UserMistakeSchema.index({ user_id: 1, 'classification_snapshot.domain': 1 });
UserMistakeSchema.index({ user_id: 1, 'classification_snapshot.grammar_knowledge_id': 1 });
UserMistakeSchema.index({ user_id: 1, 'classification_snapshot.context_id': 1 });
UserMistakeSchema.index({ question_id: 1 }, { unique: true, partialFilterExpression: { user_id: { $exists: true } } });
