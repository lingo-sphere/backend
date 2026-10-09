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
  TEACHER_REVIEWED = 'TEACHER_REVIEWED',
}

@Schema({ _id: false })
export class SkillAiFeedback {
  @Prop({ default: 0 })
  pronunciation_score: number;

  @Prop({ default: 0 })
  fluency_score: number;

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

  @Prop({ required: false })
  audio_url?: string;

  @Prop({ required: false })
  essay_text?: string;

  @Prop({ required: false })
  whisper_transcript?: string;

  @Prop({ required: true, default: 0 })
  ai_score: number;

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

  @Prop({ required: true, default: 0 })
  final_score: number;

  @Prop({ required: true, enum: SubmissionStatus, default: SubmissionStatus.AI_GRADED, index: true })
  status: string;

  @Prop({ required: false })
  submitted_at?: Date;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const UserSkillSubmissionSchema = SchemaFactory.createForClass(UserSkillSubmission);
UserSkillSubmissionSchema.index({ user_id: 1, course_id: 1, skill: 1 });
UserSkillSubmissionSchema.index({ course_id: 1, is_teacher_reviewed: 1 });
UserSkillSubmissionSchema.plugin(softDeletePlugin);
