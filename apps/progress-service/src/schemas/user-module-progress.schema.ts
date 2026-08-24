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
  previous_stage: string; // e.g. "Baseline" hoặc "Chương 1"

  @Prop({ required: false, default: 0 })
  previous_score: number;

  @Prop({ required: true, default: 0 })
  current_score: number;

  @Prop({ required: true, default: 0 })
  score_diff: number; // current_score - previous_score

  @Prop({ required: false, default: 0 })
  percentage_improvement: number;

  @Prop({ required: false })
  comparison_note: string; // e.g. "Tiến bộ +50 điểm so với Chương 1"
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

  // ========== CHALLENGE TEST (Đầu chương) ==========
  @Prop({ required: false })
  challenge_attempt_id?: string;

  @Prop({ default: 0 })
  challenge_score: number;

  @Prop({ default: false })
  is_passed_by_challenge: boolean;

  // ========== POST-MINI TEST (Cuối chương) ==========
  @Prop({ required: false })
  post_mini_attempt_id?: string;

  @Prop({ default: 0 })
  post_mini_score: number;

  // ========== SO SÁNH CUỐN CHIẾU TỪNG GIAI ĐOẠN ==========
  @Prop({ type: ProgressionComparison, required: false })
  progression_comparison?: ProgressionComparison;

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
