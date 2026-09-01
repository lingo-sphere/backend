/**
 * @file achievement.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể achievement
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type AchievementDocument = Achievement & Document;
export type AchievementModel = SoftDeleteModel<AchievementDocument>;

export enum AchievementType {
  STREAK = 'STREAK',
  MASTERY = 'MASTERY',
  COMPLETION = 'COMPLETION',
  SCORE = 'SCORE',
  PRACTICE = 'PRACTICE',
}

export enum AchievementRarity {
  COMMON = 'COMMON',
  RARE = 'RARE',
  EPIC = 'EPIC',
  LEGENDARY = 'LEGENDARY',
}

@Schema({
  collection: 'achievements',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class Achievement {
  @Prop({ required: true, unique: true, index: true })
  code: string;

  @Prop({ required: true })
  name_en: string;

  @Prop({ required: true })
  name_vi: string;

  @Prop({ required: false })
  description_en?: string;

  @Prop({ required: false })
  description_vi?: string;

  @Prop({ required: true, enum: AchievementType, default: AchievementType.PRACTICE, index: true })
  achievement_type: string;

  @Prop({ required: false })
  icon_url?: string;

  @Prop({ required: false })
  badge_color?: string;

  @Prop({ default: 0 })
  xp_reward: number;

  @Prop({ default: 0 })
  gem_reward: number;

  @Prop({ required: true, enum: AchievementRarity, default: AchievementRarity.COMMON })
  rarity: string;

  @Prop({ default: 0 })
  display_order: number;

  @Prop({ type: Object, required: true })
  criteria: Record<string, any>;

  @Prop({ default: true, index: true })
  is_active: boolean;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const AchievementSchema = SchemaFactory.createForClass(Achievement);
AchievementSchema.plugin(softDeletePlugin);
