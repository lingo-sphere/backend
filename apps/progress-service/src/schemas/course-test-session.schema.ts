// Schema Mongoose định nghĩa phiên làm bài thi khóa học (Challenge, Post-mini, Final Test).

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type CourseTestSessionDocument = CourseTestSession & Document;
export type CourseTestSessionModel = SoftDeleteModel<CourseTestSessionDocument>;

export enum CourseSessionStatus {
  IN_PROGRESS = 'IN_PROGRESS',
  SUBMITTED = 'SUBMITTED',
  EXPIRED = 'EXPIRED',
  AWAITING_GRADING = 'AWAITING_GRADING',
  FINALIZING = 'FINALIZING',
}

@Schema({
  collection: 'course_test_sessions',
  minimize: false,
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class CourseTestSession {
  @Prop() score_source?: string;
  @Prop() grading_status?: string;
  @Prop({ type: Object }) teacher_consensus_summary?: Record<string, any>;
  @Prop({ type: Object }) objective_consensus_by_skill?: Record<string, number>;
  @Prop({ type: Object }) original_auto_result?: Record<string, any>;
  @Prop() review_refresh_token?: string;
  @Prop() review_refresh_until?: Date;
  @Prop({ default: false }) result_notification_pending?: boolean;
  @Prop({ default: 0 }) review_revision?: number;
  @Prop() last_finalize_check_at?: Date;
  @Prop()
  finalizing_at?: Date;
  @Prop({ type: Object })
  assessment_snapshot?: Record<string, any>;

  @Prop({ type: Object })
  result?: Record<string, any>;

  // Stored atomically with the result so an interrupted delivery can be retried.
  @Prop({ type: Object, select: false })
  mistake_sync?: Record<string, any>;

  @Prop({ required: true, index: true })
  user_id: string;

  @Prop()
  client_attempt_key?: string;

  @Prop({ required: true, index: true })
  course_id: string;

  @Prop({ required: false, default: '' })
  module_id?: string;

  @Prop({ required: true, default: 'challenge' })
  test_type: string;

  @Prop({ default: () => new Date() })
  started_at: Date;

  @Prop({ required: true, index: true })
  expires_at: Date;

  @Prop({ default: 15 })
  duration_minutes: number;

  @Prop({ default: 80 })
  passing_score: number;

  @Prop({ default: 1 })
  order_index: number;

  @Prop({ required: true, enum: CourseSessionStatus, default: CourseSessionStatus.IN_PROGRESS, index: true })
  status: string;

  @Prop({ type: [Object], default: [] })
  interim_answers: Array<{
    question_index: number;
    question_id?: string;
    selected_index?: number;
    selected_option?: string;
    updated_at?: Date;
  }>;

  @Prop({ type: [Object], default: [] })
  raw_questions: Array<Record<string, unknown>>;

  @Prop({ required: false })
  submitted_at?: Date;

  @Prop({ default: null })
  score?: number | null;

  @Prop({ default: null })
  is_passed?: boolean | null;

  @Prop({ default: null })
  teacher_score?: number | null;

  @Prop({ default: '' })
  teacher_feedback?: string;

  @Prop({ default: null })
  teacher_id?: string;

  @Prop({ default: null })
  teacher_name?: string;

  @Prop({ default: null })
  reviewed_at?: Date;

  @Prop({ type: [Object], default: [] })
  question_reviews?: Array<{
    question_index: number;
    is_correct?: boolean;
    score?: number;
    feedback?: string;
  }>;
}

export const CourseTestSessionSchema = SchemaFactory.createForClass(CourseTestSession);
CourseTestSessionSchema.plugin(softDeletePlugin);
CourseTestSessionSchema.index({ user_id: 1, course_id: 1, module_id: 1, test_type: 1, status: 1 });
CourseTestSessionSchema.index({ expires_at: 1, status: 1 });
CourseTestSessionSchema.index(
  { user_id: 1, client_attempt_key: 1 },
  { unique: true, partialFilterExpression: { client_attempt_key: { $type: 'string' } } },
);
CourseTestSessionSchema.index({ user_id: 1, course_id: 1, status: 1, submitted_at: 1 });
