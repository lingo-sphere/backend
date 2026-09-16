/**
 * @file course-lesson.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể course-lesson
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type CourseLessonDocument = CourseLesson & Document;
export type CourseLessonModel = SoftDeleteModel<CourseLessonDocument>;

export enum LessonType {
  VIDEO = 'VIDEO',
  READING = 'READING',
  FLASHCARD = 'FLASHCARD',
  PRACTICE_QUIZ = 'PRACTICE_QUIZ',
}

@Schema({
  collection: 'course_lessons',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class CourseLesson {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'CourseModule', index: true })
  module_id: string;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'Course', index: true })
  course_id: string;

  @Prop({ required: true })
  title: string;

  @Prop({ required: true, enum: LessonType })
  lesson_type: string;

  @Prop({ required: false })
  content_html: string;

  @Prop({ required: false })
  video_url: string;

  @Prop({ required: false })
  theory_file_url?: string;

  @Prop({ required: false })
  theory_file_name?: string;

  @Prop({ type: Object, required: false })
  qualities?: Record<string, string>;

  @Prop({ required: false, type: MongooseSchema.Types.ObjectId, ref: 'ToeicExam' })
  exam_id: string;

  @Prop({ default: 0 })
  duration_seconds: number;

  @Prop({ default: false })
  is_free_preview: boolean;

  @Prop({ required: true })
  order_index: number;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const CourseLessonSchema = SchemaFactory.createForClass(CourseLesson);
CourseLessonSchema.plugin(softDeletePlugin);
