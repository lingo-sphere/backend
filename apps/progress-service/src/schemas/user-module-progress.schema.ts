// Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể user-module-progress.

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type UserModuleProgressDocument = UserModuleProgress & Document;
export type UserModuleProgressModel = SoftDeleteModel<UserModuleProgressDocument>;

export enum ModuleProgressStatus {
  LOCKED = 'LOCKED',
  IN_PROGRESS = 'IN_PROGRESS',
  COMPLETED = 'COMPLETED',
  SKIPPED_BY_CHALLENGE = 'SKIPPED_BY_CHALLENGE',
}

@Schema({ _id: false })
export class ProgressionComparison {
  @Prop({ required: false })
  previous_stage: string;

  @Prop({ required: false, default: 0 })
  previous_score: number;

  @Prop({ required: true, default: 0 })
  current_score: number;

  @Prop({ required: true, default: 0 })
  score_diff: number;

  @Prop({ required: false, default: 0 })
  percentage_improvement: number;

  @Prop({ required: false })
  comparison_note: string;
}

export interface AttemptAnswerRecord {
  question_index?: number;
  question_id?: string;
  selected_option?: string;
  selected_index?: number;
}

export interface GradedQuestionRecord {
  skill_type?: string;
  domain?: string;
  question_index?: number;
  question_id?: string;
  is_correct?: boolean;
  selected_index?: number;
  selected_option?: string;
  correct_index?: number;
  correct_answer?: string;
  explanation?: string;
}

@Schema({ _id: false })
export class TestAttemptRecord {
  @Prop({ required: false })
  passing_score?: number;

  @Prop({ required: true })
  attempt_id: string;

  @Prop({ required: true })
  test_type: string;

  @Prop({ required: true, default: 0 })
  score: number;

  @Prop({ required: false, default: 0 })
  correct_count?: number;

  @Prop({ required: false, default: 0 })
  total_questions?: number;

  @Prop({ required: true, default: false })
  is_passed: boolean;

  @Prop({ default: () => new Date() })
  submitted_at: Date;

  @Prop({ type: [Object], required: false, default: [] })
  answers?: AttemptAnswerRecord[];

  @Prop({ type: [Object], required: false, default: [] })
  graded_questions?: GradedQuestionRecord[];

  @Prop({ type: Object })
  skill_scores?: Record<string, number>;

  @Prop()
  grading_version?: string;
}

@Schema({
  collection: 'user_module_progress',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class UserModuleProgress {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, index: true })
  course_id: string;

  @Prop({ required: true, index: true })
  module_id: string;

  @Prop({ required: true, default: 1 })
  order_index: number;

  @Prop({ required: true, enum: ModuleProgressStatus, default: ModuleProgressStatus.LOCKED, index: true })
  status: string;

  @Prop({ default: false })
  is_locked_by_reminder?: boolean;

  @Prop({ required: false })
  challenge_attempt_id?: string;

  @Prop({ default: 0 })
  challenge_score: number;

  @Prop({ default: false })
  challenge_taken: boolean;

  @Prop({ default: false })
  is_passed_by_challenge: boolean;

  // Access granted by a passing assessment survives later corrections to its score.
  @Prop({ required: false })
  next_chapter_unlocked_at?: Date;

  @Prop({ required: false })
  post_mini_attempt_id?: string;

  @Prop({ default: 0 })
  post_mini_score: number;

  @Prop({ type: ProgressionComparison, required: false })
  progression_comparison?: ProgressionComparison;

  @Prop({ type: [TestAttemptRecord], default: [] })
  attempts?: TestAttemptRecord[];

  @Prop({ required: false })
  completed_at?: Date;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const UserModuleProgressSchema = SchemaFactory.createForClass(UserModuleProgress);
UserModuleProgressSchema.index({ user_id: 1, module_id: 1 }, { unique: true });
UserModuleProgressSchema.index({ user_id: 1, course_id: 1, order_index: 1 });
UserModuleProgressSchema.plugin(softDeletePlugin);
