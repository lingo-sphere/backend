import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type UserCourseProgressDocument = UserCourseProgress & Document;
export type UserCourseProgressModel = SoftDeleteModel<UserCourseProgressDocument>;

export enum ProgressStatus {
  IN_PROGRESS = 'IN_PROGRESS',
  COMPLETED = 'COMPLETED',
}

@Schema({
  collection: 'user_course_progress',
  timestamps: { createdAt: false, updatedAt: false },
})
export class UserCourseProgress {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, index: true })
  course_id: string;

  @Prop({ default: () => new Date() })
  enrolled_at: Date;

  @Prop({ default: 0 })
  completed_lessons_count: number;

  @Prop({ required: true })
  total_lessons_count: number;

  @Prop({ default: 0 })
  progress_percentage: number;

  @Prop({ default: ProgressStatus.IN_PROGRESS })
  status: string;

  @Prop({ default: () => new Date() })
  last_accessed_at: Date;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const UserCourseProgressSchema = SchemaFactory.createForClass(UserCourseProgress);
UserCourseProgressSchema.index({ user_id: 1, course_id: 1 }, { unique: true });
UserCourseProgressSchema.plugin(softDeletePlugin);
