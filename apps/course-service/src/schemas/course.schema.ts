/**
 * @file course.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể course
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';
import { ModuleTestQuestion, ModuleTestQuestionSchema } from './course-module.schema';

export type CourseDocument = Course & Document;
export type CourseModel = SoftDeleteModel<CourseDocument>;

export enum CourseCategory {
  TOEIC_2_SKILLS = 'TOEIC_2_SKILLS',
  TOEIC_4_SKILLS = 'TOEIC_4_SKILLS',
}

export enum SkillType {
  LISTENING = 'LISTENING',
  READING = 'READING',
  SPEAKING = 'SPEAKING',
  WRITING = 'WRITING',
}

export enum CourseLevel {
  BEGINNER = 'BEGINNER',
  INTERMEDIATE = 'INTERMEDIATE',
  ADVANCED = 'ADVANCED',
}

@Schema({
  collection: 'courses',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class Course {
  @Prop({ required: true })
  title: string;

  @Prop({ required: true, unique: true, index: true })
  slug: string;

  @Prop({ required: false })
  description: string;

  @Prop({ required: false })
  thumbnail_url: string;

  @Prop({ required: false })
  document_url?: string;

  @Prop({ required: false })
  document_name?: string;

  @Prop({ required: false })
  target_score: number;

  @Prop({ required: true, enum: CourseCategory, index: true })
  category: string;

  @Prop({ type: [String], enum: SkillType, default: [SkillType.LISTENING, SkillType.READING] })
  skills: string[];

  @Prop({ required: false, enum: CourseLevel })
  level: string;

  @Prop({ default: 0 })
  total_modules: number;

  @Prop({ default: 0 })
  total_lessons: number;

  @Prop({ default: 0 })
  price: number;

  @Prop({ default: 0 })
  discount_price?: number;

  @Prop({ default: 5.0 })
  rating?: number;

  @Prop({ default: 0 })
  rating_count?: number;

  @Prop({ default: 0 })
  students_count?: number;

  @Prop({ required: false })
  author_id?: string;

  @Prop({ required: false, default: 'Đội ngũ Giảng viên LingoSphere' })
  author_name?: string;

  @Prop({ required: false })
  author_email?: string;

  @Prop({ required: false })
  author_avatar?: string;

  @Prop({ required: false, default: 'Giảng viên chuyên môn' })
  author_title?: string;

  @Prop({ required: false })
  author_bio?: string;

  @Prop({ default: false })
  is_published: boolean;

  @Prop({ default: 'PUBLISHED', index: true })
  approval_status: string;

  @Prop({ required: false })
  rejection_reason?: string;

  @Prop({ required: false })
  pre_test_exam_id?: string;

  @Prop({ required: false })
  final_test_exam_id?: string;

  @Prop({ default: 70 })
  final_test_passing_score?: number;

  @Prop({ type: [ModuleTestQuestionSchema], default: [] })
  final_test_questions?: ModuleTestQuestion[];

  @Prop({ required: false })
  final_test_audio_url?: string;

  @Prop({ required: false })
  final_test_speaking_prompt?: string;

  @Prop({ required: false })
  final_test_speaking_file_url?: string;

  @Prop({ required: false })
  final_test_writing_prompt?: string;

  @Prop({ required: false })
  final_test_writing_file_url?: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const CourseSchema = SchemaFactory.createForClass(Course);

CourseSchema.plugin(softDeletePlugin);
