/**
 * @file user-course-progress.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể user-course-progress
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type UserCourseProgressDocument = UserCourseProgress & Document;
export type UserCourseProgressModel = SoftDeleteModel<UserCourseProgressDocument>;

export enum ProgressStatus {
  IN_PROGRESS = 'IN_PROGRESS',
  COMPLETED = 'COMPLETED',
  ARCHIVED = 'ARCHIVED',
}

export enum BaselineSource {
  PRE_TEST_4K = 'PRE_TEST_4K',
  PRE_TEST_2K = 'PRE_TEST_2K',
  SELF_DECLARED = 'SELF_DECLARED',
  POST_MINI_CH1 = 'POST_MINI_CH1',
  NONE = 'NONE',
}

@Schema({ _id: false })
export class GrowthChartPoint {
  @Prop({ required: true })
  stage: string;

  @Prop({ required: true })
  score: number;

  @Prop({ default: () => new Date() })
  timestamp?: Date;
}

@Schema({ _id: false })
export class FinalTestAttemptRecord {
  @Prop({ required: true })
  attempt_id: string;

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
}

@Schema({
  collection: 'user_course_progress',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class UserCourseProgress {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, index: true })
  course_id: string;

  @Prop({ default: () => new Date() })
  enrolled_at: Date;

  @Prop({ required: true, enum: BaselineSource, default: BaselineSource.NONE, index: true })
  baseline_source: string;

  @Prop({ default: 0 })
  baseline_score: number;

  @Prop({ type: Object, default: {} })
  baseline_skills?: Record<string, number>;

  @Prop({ default: false })
  is_baseline_established: boolean;

  @Prop({ default: 0 })
  completed_lessons_count: number;

  @Prop({ required: true })
  total_lessons_count: number;

  @Prop({ default: 0 })
  completed_modules_count: number;

  @Prop({ default: 0 })
  total_modules_count: number;

  @Prop({ default: 0 })
  progress_percentage: number;

  @Prop({ default: ProgressStatus.IN_PROGRESS, index: true })
  status: string;

  @Prop({ required: false })
  final_test_attempt_id?: string;

  @Prop({ default: 0 })
  final_test_score: number;

  @Prop({ type: [FinalTestAttemptRecord], default: [] })
  final_test_attempts?: FinalTestAttemptRecord[];

  @Prop({ default: 0 })
  total_score_growth: number;

  @Prop({ default: 0 })
  total_growth_percentage: number;

  @Prop({ type: [GrowthChartPoint], default: [] })
  growth_chart_data: GrowthChartPoint[];

  @Prop({ default: () => new Date() })
  last_accessed_at: Date;

  @Prop({ required: false })
  completed_at?: Date;

  created_at?: Date;
  updated_at?: Date;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const UserCourseProgressSchema = SchemaFactory.createForClass(UserCourseProgress);
UserCourseProgressSchema.index({ user_id: 1, course_id: 1 }, { unique: true });
UserCourseProgressSchema.plugin(softDeletePlugin);
