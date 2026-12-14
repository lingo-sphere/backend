/**
 * @file course-review.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu đánh giá khóa học của học viên
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type CourseReviewDocument = CourseReview & Document;
export type CourseReviewModel = SoftDeleteModel<CourseReviewDocument>;

@Schema({
  collection: 'course_reviews',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class CourseReview {
  @Prop({ required: true, index: true })
  course_id: string;

  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true })
  user_name: string;

  @Prop({ required: false })
  user_avatar?: string;

  @Prop({ required: true, min: 1, max: 5 })
  rating: number;

  @Prop({ required: false, default: '' })
  content: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const CourseReviewSchema = SchemaFactory.createForClass(CourseReview);
CourseReviewSchema.plugin(softDeletePlugin);
// Mỗi tài khoản chỉ có một đánh giá (chưa xóa) cho mỗi khóa học
CourseReviewSchema.index(
  { course_id: 1, user_id: 1 },
  { unique: true, partialFilterExpression: { isDeleted: false }, name: 'uniq_course_user_review' },
);
