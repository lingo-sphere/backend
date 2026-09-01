/**
 * @file course-note.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu ghi chú bài học của học viên
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type CourseNoteDocument = CourseNote & Document;
export type CourseNoteModel = SoftDeleteModel<CourseNoteDocument>;

@Schema({
  collection: 'course_notes',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class CourseNote {
  @Prop({ required: true, index: true })
  course_id: string;

  @Prop({ required: true, index: true })
  lesson_id: string;

  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: false, default: '' })
  lesson_title: string;

  @Prop({ required: true, default: 0 })
  timestamp: number;

  @Prop({ required: false, default: '00:00' })
  formatted_time: string;

  @Prop({ required: true })
  content: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const CourseNoteSchema = SchemaFactory.createForClass(CourseNote);
CourseNoteSchema.plugin(softDeletePlugin);
