/**
 * @file user-daily-goal.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể user-daily-goal
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type UserDailyGoalDocument = UserDailyGoal & Document;
export type UserDailyGoalModel = SoftDeleteModel<UserDailyGoalDocument>;

export enum GoalType {
  XP = 'XP',
  TIME = 'TIME',
  PRACTICE = 'PRACTICE',
  STREAK = 'STREAK',
  CUSTOM = 'CUSTOM',
}

@Schema({
  collection: 'user_daily_goals',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class UserDailyGoal {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, index: true })
  date: string;

  @Prop({ required: true, enum: GoalType, default: GoalType.TIME, index: true })
  goal_type: string;

  @Prop({ required: true })
  target_value: number;

  @Prop({ default: 0 })
  current_value: number;

  @Prop({ default: 0 })
  progress_percent: number;

  @Prop({ required: true, default: 'IN_PROGRESS', index: true })
  status: string;

  @Prop({ required: false })
  completed_at?: Date;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const UserDailyGoalSchema = SchemaFactory.createForClass(UserDailyGoal);
UserDailyGoalSchema.plugin(softDeletePlugin);
UserDailyGoalSchema.index({ user_id: 1, date: 1, goal_type: 1 }, { unique: true });
