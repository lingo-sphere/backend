/**
 * @file user-achievement.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể user-achievement
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type UserAchievementDocument = UserAchievement & Document;
export type UserAchievementModel = SoftDeleteModel<UserAchievementDocument>;

@Schema({
  collection: 'user_achievements',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class UserAchievement {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'Achievement', index: true })
  achievement_id: string;

  @Prop({ default: 0 })
  progress_current: number;

  @Prop({ required: false })
  progress_target?: number;

  @Prop({ default: 0 })
  progress_percent: number;

  @Prop({ required: true, default: 'IN_PROGRESS', index: true })
  status: string;

  @Prop({ default: 0 })
  xp_earned: number;

  @Prop({ default: 0 })
  gems_earned: number;

  @Prop({ required: false })
  unlocked_at?: Date;

  @Prop({ default: false })
  is_claimed: boolean;

  @Prop({ required: false })
  claimed_at?: Date;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const UserAchievementSchema = SchemaFactory.createForClass(UserAchievement);
UserAchievementSchema.plugin(softDeletePlugin);
UserAchievementSchema.index({ user_id: 1, achievement_id: 1 }, { unique: true });
