// Schema Mongoose định nghĩa cấu trúc dữ liệu lượt thi thử TOEIC.

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type ExamAttemptDocument = ExamAttempt & Document;
export type ExamAttemptModel = SoftDeleteModel<ExamAttemptDocument>;

export enum AttemptType {
  FULL_TEST = 'FULL_TEST',
  PART_PRACTICE = 'PART_PRACTICE',
  SECTION_PRACTICE = 'SECTION_PRACTICE',
  PLACEMENT = 'PLACEMENT',
}

export enum AttemptStatus {
  IN_PROGRESS = 'IN_PROGRESS',
  SUBMITTED = 'SUBMITTED',
  EXPIRED = 'EXPIRED',
  CANCELLED = 'CANCELLED',
}

@Schema({
  collection: 'toeic_exam_attempts',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class ExamAttempt {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'ToeicExam', index: true })
  exam_id: string;

  @Prop({ required: false })
  exam_title?: string;

  @Prop({ required: false })
  exam_code?: string;

  @Prop({ required: false })
  exam_type?: string;

  @Prop({ required: true, enum: AttemptType, default: AttemptType.FULL_TEST })
  attempt_type: string;

  @Prop({ required: false })
  target_part: number;

  @Prop({ type: [Number], default: [] })
  target_parts: number[];

  @Prop({ default: () => new Date() })
  started_at: Date;

  @Prop({ required: false })
  expires_at?: Date;

  @Prop({ type: [Object], default: [] })
  interim_answers?: Array<{
    question_id: string;
    selected_option?: string;
    recording_media_id?: string;
    recording_storage_key?: string;
    recording_sha256?: string;
    question_number?: number;
    updated_at?: Date;
  }>;

  @Prop({ required: false })
  submitted_at: Date;

  @Prop({ default: 0 })
  total_time_seconds: number;

  @Prop({ default: 0 })
  total_questions: number;

  @Prop({ default: 0 })
  answered_questions: number;

  @Prop({ default: 0 })
  skipped_questions: number;

  @Prop({ default: 0 })
  correct_questions: number;

  @Prop({ default: 0 })
  incorrect_questions: number;

  @Prop({ default: 0 })
  listening_raw_score: number;

  @Prop({ default: 0 })
  reading_raw_score: number;

  @Prop({ default: 5 })
  listening_scaled_score: number;

  @Prop({ default: 5 })
  reading_scaled_score: number;

  @Prop({ default: 10 })
  total_scaled_score: number;

  @Prop({ required: false })
  speaking_raw_score?: number;

  @Prop({ required: false })
  writing_raw_score?: number;

  @Prop({ required: false })
  speaking_scaled_score?: number;

  @Prop({ required: false })
  writing_scaled_score?: number;

  @Prop({ required: false })
  sw_total_scaled_score?: number;

  @Prop({ required: false, default: 'ETS_2024' })
  scoring_version: string;

  @Prop({ required: true, enum: AttemptStatus, default: AttemptStatus.IN_PROGRESS, index: true })
  status: string;

  @Prop({ default: false })
  is_submitting?: boolean;

  @Prop({ default: false, index: true })
  is_best_attempt: boolean;

  @Prop({ default: 0 })
  improvement_vs_previous: number;

  @Prop({ required: false })
  teacher_feedback?: string;

  @Prop({ default: false })
  is_score_manually_edited?: boolean;

  @Prop({ required: false })
  score_edited_by?: string;

  @Prop({ required: false })
  score_edited_at?: Date;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;

  @Prop({ type: Object, required: false, select: false })
  mistake_sync?: Record<string, any>;

  @Prop({ type: Object, required: false, select: false })
  writing_srs_sync?: Record<string, any>;

  @Prop({ type: Object, required: false, select: false })
  speaking_srs_sync?: Record<string, any>;

  created_at?: Date;
  updated_at?: Date;
}

export const ExamAttemptSchema = SchemaFactory.createForClass(ExamAttempt);
ExamAttemptSchema.plugin(softDeletePlugin);
ExamAttemptSchema.index({ user_id: 1, exam_id: 1 });
ExamAttemptSchema.index({ user_id: 1, status: 1 });
ExamAttemptSchema.index({ expires_at: 1, status: 1 });
ExamAttemptSchema.index({ 'mistake_sync.status': 1, submitted_at: 1 });
ExamAttemptSchema.index({ 'writing_srs_sync.status': 1, submitted_at: 1 });
ExamAttemptSchema.index({ 'speaking_srs_sync.status': 1, submitted_at: 1 });
