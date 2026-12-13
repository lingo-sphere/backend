// Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể user-course-progress.

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';
import { AttemptAnswerRecord, GradedQuestionRecord } from './user-module-progress.schema';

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
  @Prop({ required: false })
  passing_score?: number;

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

  @Prop({ type: [Object], required: false, default: [] })
  answers?: AttemptAnswerRecord[];

  @Prop({ type: [Object], required: false, default: [] })
  graded_questions?: GradedQuestionRecord[];

  @Prop({ type: Object })
  skill_scores?: Record<string, number>;

  @Prop()
  grading_version?: string;
}

@Schema({ _id: false })
export class CourseStudySchedule {
  @Prop({ default: false })
  is_reminder_enabled: boolean;

  @Prop({ required: false, default: '20:00' })
  reminder_time?: string;

  @Prop({ type: [String], default: ['T2', 'T4', 'T6'] })
  reminder_days?: string[];

  @Prop({ default: 30 })
  study_duration_minutes: number;

  @Prop({ default: true })
  is_email_notification_enabled: boolean;

  @Prop({ required: false })
  last_step1_sent_date?: string;

  @Prop({ required: false })
  last_step2_sent_date?: string;
}

@Schema({ _id: false })
export class CourseChapterLockState {
  @Prop({ default: 0 })
  violation_count: number;

  @Prop({ default: false })
  is_locked: boolean;

  @Prop({ default: 1 })
  current_chapter_order: number;

  @Prop({ required: false })
  locked_chapter_order?: number;

  @Prop({ required: false })
  locked_module_id?: string;

  @Prop({ required: false })
  retest_required_module_id?: string;

  @Prop({ required: false })
  retest_module_id?: string;

  @Prop({ default: 70 })
  retest_passing_score: number;

  @Prop({ required: false })
  locked_at?: Date;

  @Prop({ required: false })
  unlocked_at?: Date;

  @Prop({ required: false })
  reason?: string;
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

  @Prop({ type: Object, default: null })
  baseline_evidence?: Record<string, any>;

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

  @Prop({ type: Number, default: null })
  total_score_growth: number | null;

  @Prop({ type: Number, default: null })
  total_growth_percentage: number | null;

  @Prop({ type: [GrowthChartPoint], default: [] })
  growth_chart_data: GrowthChartPoint[];

  @Prop({ type: CourseStudySchedule, default: () => ({}) })
  study_schedule: CourseStudySchedule;

  @Prop({ type: CourseChapterLockState, default: () => ({}) })
  chapter_lock: CourseChapterLockState;

  @Prop({ required: false })
  last_video_watched_at?: Date;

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
