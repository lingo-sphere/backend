import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type ToeicExamDocument = ToeicExam & Document;
export type ToeicExamModel = SoftDeleteModel<ToeicExamDocument>;

export enum ExamType {
  FULL_TEST = 'FULL_TEST',
  PRACTICE_TEST = 'PRACTICE_TEST',
  MOCK_TEST = 'MOCK_TEST',
  DIAGNOSTIC_TEST = 'DIAGNOSTIC_TEST',
  FULL_SKILLS = 'FULL_SKILLS',
}

@Schema({
  collection: 'toeic_exams',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class ToeicExam {
  @Prop({ required: true })
  title: string;

  @Prop({ required: true, unique: true, index: true })
  code: string; // VD: ETS_2024_TEST_01

  @Prop({ required: false })
  description: string;

  @Prop({ required: true, enum: ExamType, default: ExamType.FULL_TEST, index: true })
  exam_type: string;

  @Prop({ required: true, default: 'LR', index: true })
  skills_enabled: string; // LR (2 skills), LRSW (4 skills)

  // Phát hành & Loại đề
  @Prop({ required: false, default: 2024, index: true })
  release_year: number;

  @Prop({ required: false, default: 'ETS', index: true })
  exam_series: string; // ETS, HACKER, IDP, LANGMASTER

  @Prop({ required: false, default: 'OFFICIAL' })
  exam_variant: string;

  @Prop({ default: true, index: true })
  is_official: boolean;

  // Listening
  @Prop({ default: 100 })
  listening_question_count: number;

  @Prop({ default: 45 })
  listening_duration_minutes: number;

  // Reading
  @Prop({ default: 100 })
  reading_question_count: number;

  @Prop({ default: 75 })
  reading_duration_minutes: number;

  // Tổng hợp
  @Prop({ default: 200 })
  total_questions: number;

  @Prop({ default: 120 })
  duration_minutes: number; // Tổng phút (Listening + Reading)

  @Prop({ required: false, default: 'MEDIUM' })
  difficulty_level: string;

  @Prop({ required: false, default: 750 })
  target_score: number;

  // Scoring
  @Prop({ required: false, default: 'ETS_2024' })
  scoring_version: string;

  @Prop({ default: 500 })
  passing_score: number;

  // Cấu hình thi
  @Prop({ default: false })
  is_shuffled: boolean;

  @Prop({ default: true })
  show_result_immediately: boolean;

  @Prop({ default: true })
  allow_review: boolean;

  @Prop({ default: true })
  allow_retry: boolean;

  @Prop({ default: 0 })
  max_attempts: number; // 0 = unlimited

  @Prop({ required: false })
  thumbnail_url: string;

  @Prop({ required: true, default: 'PUBLISHED', index: true })
  status: string; // DRAFT, APPROVED, PUBLISHED, ARCHIVED

  @Prop({ default: false })
  is_published: boolean;

  @Prop({ default: 0 })
  total_attempts: number;

  @Prop({ default: 0 })
  avg_score: number;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const ToeicExamSchema = SchemaFactory.createForClass(ToeicExam);
ToeicExamSchema.plugin(softDeletePlugin);
ToeicExamSchema.index({ exam_type: 1, status: 1 });
ToeicExamSchema.index({ exam_series: 1, is_official: 1 });
