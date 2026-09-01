/**
 * @file user-lesson-record.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể user-lesson-record
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type UserLessonRecordDocument = UserLessonRecord & Document;
export type UserLessonRecordModel = SoftDeleteModel<UserLessonRecordDocument>;

@Schema({
  collection: 'user_lesson_records',
  timestamps: { createdAt: false, updatedAt: false },
})
export class UserLessonRecord {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, index: true })
  course_id: string;

  @Prop({ required: true, index: true })
  lesson_id: string;

  @Prop({ default: false })
  is_completed: boolean;

  @Prop({ default: 0 })
  score: number;

  @Prop({ default: 0 })
  time_spent_seconds: number;

  @Prop({ required: false })
  completed_at: Date;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const UserLessonRecordSchema = SchemaFactory.createForClass(UserLessonRecord);
UserLessonRecordSchema.index({ user_id: 1, lesson_id: 1 }, { unique: true });
UserLessonRecordSchema.plugin(softDeletePlugin);
