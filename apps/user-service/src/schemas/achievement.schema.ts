import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type AchievementDocument = Achievement & Document;
export type AchievementModel = SoftDeleteModel<AchievementDocument>;

export enum AchievementCategory {
  STREAK = 'STREAK',
  XP = 'XP',
  PRACTICE = 'PRACTICE',
  VOCABULARY = 'VOCABULARY',
  COURSE = 'COURSE',
  EXAM = 'EXAM',
  SPECIAL = 'SPECIAL',
}

@Schema({
  collection: 'achievements',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class Achievement {
  @Prop({ required: true, unique: true })
  code: string; // e.g. STREAK_7_DAYS, XP_1000, PRACTICE_50, FIRST_EXAM

  @Prop({ required: true })
  name: string;

  @Prop({ required: false })
  name_vi?: string;

  @Prop({ required: true })
  description: string;

  @Prop({ required: false })
  description_vi?: string;

  @Prop({ required: false })
  icon_url?: string;

  @Prop({ required: true, enum: AchievementCategory, default: AchievementCategory.PRACTICE, index: true })
  category: string;

  @Prop({ required: true, default: 1 })
  required_value: number; // e.g. 7 days, 1000 XP, 50 questions

  @Prop({ default: 50 })
  reward_xp: number;

  @Prop({ default: 10 })
  reward_gems: number;

  @Prop({ default: 1 })
  tier: number; // 1: Bronze, 2: Silver, 3: Gold, 4: Diamond

  @Prop({ default: true })
  is_active: boolean;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const AchievementSchema = SchemaFactory.createForClass(Achievement);
AchievementSchema.plugin(softDeletePlugin);
