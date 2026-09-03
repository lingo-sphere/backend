/**
 * @file course-qna.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu Hỏi & Đáp (Q&A) trong khóa học
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type CourseQnADocument = CourseQnA & Document;
export type CourseQnAModel = SoftDeleteModel<CourseQnADocument>;

@Schema({ _id: false })
export class QnAAnswer {
  @Prop({ required: true })
  id: string;

  @Prop({ required: false })
  user_id?: string;

  @Prop({ required: true })
  author: string;

  @Prop({ required: false, default: 'Học viên' })
  author_role: string;

  @Prop({ required: false })
  author_avatar?: string;

  @Prop({ required: true })
  body: string;

  @Prop({ default: 0 })
  upvotes: number;

  @Prop({ default: () => new Date() })
  created_at: Date;
}

export const QnAAnswerSchema = SchemaFactory.createForClass(QnAAnswer);

@Schema({
  collection: 'course_qna',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class CourseQnA {
  @Prop({ required: true, index: true })
  course_id: string;

  @Prop({ required: false, index: true })
  lesson_id?: string;

  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: false, default: 'Bài học hiện tại' })
  lesson_title?: string;

  @Prop({ required: true })
  author_name: string;

  @Prop({ required: false })
  author_avatar?: string;

  @Prop({ default: false })
  is_anonymous: boolean;

  @Prop({ required: true })
  title: string;

  @Prop({ required: false, default: '' })
  body: string;

  @Prop({ default: 0 })
  upvotes: number;

  @Prop({ type: [String], default: [] })
  upvoted_user_ids: string[];

  @Prop({ default: false })
  is_answered: boolean;

  @Prop({ type: [QnAAnswerSchema], default: [] })
  answers: QnAAnswer[];

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const CourseQnASchema = SchemaFactory.createForClass(CourseQnA);
CourseQnASchema.plugin(softDeletePlugin);
