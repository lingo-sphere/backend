/**
 * @file course-module.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể course-module
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type CourseModuleDocument = CourseModule & Document;
export type CourseModuleModel = SoftDeleteModel<CourseModuleDocument>;

@Schema({ _id: false })
export class ModuleTestQuestion {
  @Prop({ required: false })
  id?: string;

  @Prop({ required: false })
  exercise_type?: string;

  @Prop({ required: false })
  grammar_knowledge_id?: string;

  @Prop({ required: true })
  question_text: string;

  @Prop({ type: [String], default: [] })
  options: string[];

  @Prop({ required: true })
  correct_answer: string;

  @Prop({ required: false })
  explanation?: string;

  @Prop({ required: false })
  media_url?: string;

  @Prop({ required: false })
  image_url?: string;

  @Prop({ required: false, enum: ['LISTENING', 'READING', 'SPEAKING', 'WRITING'] })
  skill_type?: string;

  @Prop({ required: false })
  part_number?: number;

  @Prop({ required: false })
  context_id?: string;
}

export const ModuleTestQuestionSchema = SchemaFactory.createForClass(ModuleTestQuestion);

@Schema({
  collection: 'course_modules',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class CourseModule {
  @Prop({ type: Object })
  assessment_config?: Record<string, any>;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'Course', index: true })
  course_id: string;

  @Prop({ required: true })
  title: string;

  @Prop({ required: false })
  description: string;

  @Prop({ required: true })
  order_index: number;

  @Prop({ default: false })
  is_free_preview: boolean;

  @Prop({ required: false })
  theory_file_url?: string;

  @Prop({ required: false })
  theory_file_name?: string;

  @Prop({ required: false })
  challenge_test_exam_id?: string;

  @Prop({ default: 80 })
  challenge_passing_score: number;

  @Prop({ default: 15, min: 1, max: 240, validate: Number.isInteger })
  challenge_duration_minutes: number;

  @Prop({ type: [ModuleTestQuestion], default: [] })
  challenge_questions: ModuleTestQuestion[];

  @Prop({ required: false })
  post_mini_test_exam_id?: string;

  @Prop({ default: 60 })
  post_mini_passing_score: number;

  @Prop({ type: [ModuleTestQuestion], default: [] })
  post_mini_questions: ModuleTestQuestion[];

  @Prop({ required: false })
  test_audio_url?: string;

  @Prop({ required: false })
  challenge_audio_url?: string;

  @Prop({ required: false })
  audio_url?: string;

  @Prop({ required: false })
  speaking_prompt?: string;

  @Prop({ required: false })
  speaking_file_url?: string;

  @Prop({ required: false })
  writing_prompt?: string;

  @Prop({ required: false })
  writing_file_url?: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const CourseModuleSchema = SchemaFactory.createForClass(CourseModule);
CourseModuleSchema.plugin(softDeletePlugin);
