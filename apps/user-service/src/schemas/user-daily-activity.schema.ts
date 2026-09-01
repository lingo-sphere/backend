/**
 * @file user-daily-activity.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể user-daily-activity
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type UserDailyActivityDocument = UserDailyActivity & Document;
export type UserDailyActivityModel = SoftDeleteModel<UserDailyActivityDocument>;

@Schema({
  collection: 'user_daily_activities',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class UserDailyActivity {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, index: true })
  activity_date: string;

  @Prop({ default: 0 })
  xp_gained: number;

  @Prop({ default: 0 })
  minutes_spent: number;

  @Prop({ default: 0 })
  lessons_completed_count: number;

  @Prop({ default: 0 })
  practice_questions_count: number;

  @Prop({ default: 0 })
  vocabulary_reviewed_count: number;

  @Prop({ default: 0 })
  exams_completed_count: number;

  @Prop({ default: false })
  streak_updated: boolean;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const UserDailyActivitySchema = SchemaFactory.createForClass(UserDailyActivity);
UserDailyActivitySchema.plugin(softDeletePlugin);
UserDailyActivitySchema.index({ user_id: 1, activity_date: 1 }, { unique: true });
