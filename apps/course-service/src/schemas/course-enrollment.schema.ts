/**
 * @file course-enrollment.schema.ts
 * @description Schema Mongoose định nghĩa thông tin ghi danh / mua khóa học của học viên
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type CourseEnrollmentDocument = CourseEnrollment & Document;
export type CourseEnrollmentModel = SoftDeleteModel<CourseEnrollmentDocument>;

@Schema({
  collection: 'course_enrollments',
  timestamps: { createdAt: 'enrolled_at', updatedAt: 'updated_at' },
})
export class CourseEnrollment {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, index: true })
  course_id: string;

  @Prop({ default: 'ACTIVE' })
  status: string;

  @Prop({ default: () => new Date() })
  enrolled_at: Date;
}

export const CourseEnrollmentSchema = SchemaFactory.createForClass(CourseEnrollment);
CourseEnrollmentSchema.plugin(softDeletePlugin);
CourseEnrollmentSchema.index({ user_id: 1, course_id: 1 }, { unique: true });
