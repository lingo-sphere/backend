/**
 * @file toeic-skills-exam.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể toeic-skills-exam
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type ToeicSkillsExamDocument = ToeicSkillsExam & Document;
export type ToeicSkillsExamModel = SoftDeleteModel<ToeicSkillsExamDocument>;
export type ToeicSkillsExamQuestionDocument = ToeicSkillsExamQuestion & Document;
export type ToeicSkillsExamQuestionModel = SoftDeleteModel<ToeicSkillsExamQuestionDocument>;
export type ToeicSkillsAttemptDocument = ToeicSkillsAttempt & Document;
export type ToeicSkillsAttemptModel = SoftDeleteModel<ToeicSkillsAttemptDocument>;

@Schema({
  collection: 'toeic_skills_exams',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class ToeicSkillsExam {
  @Prop({ required: true })
  title: string;

  @Prop({ required: true, unique: true, index: true })
  code: string;

  @Prop({ required: false })
  description: string;

  @Prop({ required: true, default: 'FULL_SKILLS', index: true })
  exam_type: string;

  @Prop({ default: true })
  speaking_enabled: boolean;

  @Prop({ default: true })
  writing_enabled: boolean;

  @Prop({ default: true })
  reading_enabled: boolean;

  @Prop({ default: 600 })
  passing_score: number;

  @Prop({ required: true, default: 'PUBLISHED', index: true })
  status: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}
export const ToeicSkillsExamSchema = SchemaFactory.createForClass(ToeicSkillsExam);
ToeicSkillsExamSchema.plugin(softDeletePlugin);

@Schema({
  collection: 'toeic_skills_exam_questions',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class ToeicSkillsExamQuestion {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'ToeicSkillsExam', index: true })
  exam_id: string;

  @Prop({ required: true, index: true })
  skill_type: string;

  @Prop({ required: false })
  speaking_question_id: string;

  @Prop({ required: false })
  writing_question_id: string;

  @Prop({ required: false })
  reading_question_id: string;

  @Prop({ default: 1 })
  order_index: number;

  @Prop({ default: false })
  isDeleted?: boolean;
}
export const ToeicSkillsExamQuestionSchema = SchemaFactory.createForClass(ToeicSkillsExamQuestion);
ToeicSkillsExamQuestionSchema.plugin(softDeletePlugin);

@Schema({
  collection: 'toeic_skills_attempts',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class ToeicSkillsAttempt {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'ToeicSkillsExam', index: true })
  exam_id: string;

  @Prop({ default: 0 })
  overall_score: number;

  @Prop({ default: 0 })
  speaking_score: number;

  @Prop({ default: 0 })
  writing_score: number;

  @Prop({ default: 0 })
  reading_score: number;

  @Prop({ default: 0 })
  total_time_seconds: number;

  @Prop({ required: true, default: 'IN_PROGRESS', index: true })
  status: string;

  @Prop({ default: () => new Date() })
  started_at: Date;

  @Prop({ required: false })
  completed_at: Date;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}
export const ToeicSkillsAttemptSchema = SchemaFactory.createForClass(ToeicSkillsAttempt);
ToeicSkillsAttemptSchema.plugin(softDeletePlugin);
