/**
 * @file user-skill-submission.schema.ts
 * @description Schema Mongoose quản lý bài nộp kỹ năng Speaking và Writing của học viên, lưu trữ bản ghi âm, bản bóc tách Whisper STT, điểm số AI chấm sơ bộ và điểm số/lời phê do giáo viên duyệt và chỉnh sửa.
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type UserSkillSubmissionDocument = UserSkillSubmission & Document;
export type UserSkillSubmissionModel = SoftDeleteModel<UserSkillSubmissionDocument>;

export enum SkillSubmissionType {
  SPEAKING = 'SPEAKING',
  WRITING = 'WRITING',
  LISTENING = 'LISTENING',
  READING = 'READING',
}

export enum SubmissionStatus {
  AI_GRADED = 'AI_GRADED',
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  GRADING_FAILED = 'GRADING_FAILED',
  REVIEW_REQUIRED = 'REVIEW_REQUIRED',
  WAITING_TEACHER = 'WAITING_TEACHER',
  TEACHER_GRADING = 'TEACHER_GRADING',
  TEACHER_REVIEWED = 'TEACHER_REVIEWED',
}

@Schema({ _id: false })
export class SkillAiFeedback {
  @Prop({ default: null })
  pronunciation_score: number | null;

  @Prop({ default: null })
  fluency_score: number | null;

  @Prop({ default: 0 })
  grammar_score: number;

  @Prop({ default: 0 })
  vocabulary_score: number;

  @Prop({ required: false })
  detailed_comment: string;

  @Prop({ type: [String], default: [] })
  improvement_tips: string[];
}

@Schema({
  collection: 'user_skill_submissions',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class UserSkillSubmission {
  @Prop({ type: [Object], default: [] })
  grade_change_notifications?: Array<{ event_id: string; payload: Record<string, any> }>;
  @Prop() score_source?: string;
  @Prop() grading_status?: string;
  @Prop() original_ai_score?: number;
  @Prop({ type: Object }) teacher_consensus_summary?: Record<string, any>;
  @Prop({ type: [Object], default: undefined }) recording_refs?: Record<string, any>[];
  @Prop({ index: true }) recording_group?: string;
  @Prop() audio_archived_at?: Date;
  @Prop() audio_deleted_at?: Date;
  @Prop() ai_deadline_at?: Date;
  @Prop({ default: 'AI' }) grading_owner?: string;
  @Prop() teacher_queue_entered_at?: Date;
  @Prop() teacher_handoff_reason?: string;
  @Prop() teacher_claimed_by?: string;
  @Prop() teacher_claimed_name?: string;
  @Prop() teacher_claimed_at?: Date;
  @Prop({ type: Object }) late_ai_evaluation?: Record<string, any>;
  @Prop() late_ai_received_at?: Date;
  @Prop({ default: 0 }) review_revision?: number;
  @Prop({ type: Object }) grading_comparison?: Record<string, any>;
  @Prop({ type: Object }) teacher_grading?: Record<string, any>;
  @Prop({ index: true })
  session_id?: string;

  @Prop({ type: Object })
  task_snapshot?: Record<string, any>;

  @Prop({ type: Object })
  ai_evaluation?: Record<string, any>;

  @Prop()
  grading_version?: string;

  @Prop()
  evaluation_id?: string;

  @Prop()
  grading_model?: string;

  @Prop()
  grading_error?: string;

  @Prop()
  grading_started_at?: Date;

  @Prop()
  grading_token?: string;

  @Prop({ default: 0 }) grading_retry_count?: number;
  @Prop() next_grading_at?: Date;
  @Prop() grading_error_code?: string;

  @Prop({ type: [Object], default: [] })
  review_history?: Array<Record<string, any>>;

  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: false })
  user_name?: string;

  @Prop({ required: false })
  user_email?: string;

  @Prop({ required: true, index: true })
  course_id: string;

  @Prop({ required: false, index: true })
  module_id?: string;

  @Prop({ required: true, default: 'POST_MINI' })
  test_type: string;

  @Prop({ required: true, enum: SkillSubmissionType, index: true })
  skill: string;

  /** Thứ tự task trong đề (đề có nhiều câu Speaking/Writing). Bài nộp cũ không có = task 0. */
  @Prop({ default: 0 })
  task_index?: number;

  @Prop({ required: false })
  task_key?: string;

  @Prop({ required: false })
  audio_url?: string;

  @Prop({ required: false })
  essay_text?: string;

  @Prop({ required: false })
  whisper_transcript?: string;

  @Prop({ default: null })
  ai_score: number | null;

  @Prop({ type: SkillAiFeedback, required: false })
  ai_feedback?: SkillAiFeedback;

  @Prop({ required: false })
  teacher_score?: number;

  @Prop({ required: false })
  teacher_feedback?: string;

  @Prop({ required: false })
  teacher_id?: string;

  @Prop({ required: false })
  teacher_name?: string;

  @Prop({ default: false, index: true })
  is_teacher_reviewed: boolean;

  @Prop({ default: null })
  final_score: number | null;

  @Prop({ required: true, enum: SubmissionStatus, default: SubmissionStatus.PENDING, index: true })
  status: string;

  @Prop({ required: false })
  submitted_at?: Date;

  @Prop({ type: Object, required: false, select: false })
  writing_srs_sync?: Record<string, any>;

  @Prop({ type: Object, required: false, select: false })
  speaking_srs_sync?: Record<string, any>;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const UserSkillSubmissionSchema = SchemaFactory.createForClass(UserSkillSubmission);
UserSkillSubmissionSchema.index({ user_id: 1, course_id: 1, skill: 1 });
UserSkillSubmissionSchema.index({ course_id: 1, is_teacher_reviewed: 1 });
UserSkillSubmissionSchema.index(
  { user_id: 1, session_id: 1, skill: 1, task_index: 1 },
  { unique: true, name: 'user_session_skill_task_unique', partialFilterExpression: { session_id: { $type: 'string' } } },
);
UserSkillSubmissionSchema.index({ status: 1, ai_deadline_at: 1 });
UserSkillSubmissionSchema.index({ 'grade_change_notifications.event_id': 1 }, { sparse: true });
UserSkillSubmissionSchema.index({ course_id: 1, status: 1, teacher_queue_entered_at: 1 });
UserSkillSubmissionSchema.index({ 'writing_srs_sync.status': 1, submitted_at: 1 });
UserSkillSubmissionSchema.index({ 'speaking_srs_sync.status': 1, submitted_at: 1 });
UserSkillSubmissionSchema.plugin(softDeletePlugin);
