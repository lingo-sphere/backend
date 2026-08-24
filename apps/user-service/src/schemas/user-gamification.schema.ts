import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type UserGamificationDocument = UserGamification & Document;
export type UserGamificationModel = SoftDeleteModel<UserGamificationDocument>;

export class UnlockedBadge {
  @Prop({ required: true })
  badge_id: string;

  @Prop({ default: () => new Date() })
  unlocked_at: Date;
}

@Schema({
  collection: 'user_gamifications',
  timestamps: { createdAt: false, updatedAt: 'updated_at' },
})
export class UserGamification {
  @Prop({ required: true, unique: true, index: true })
  user_id: string;

  @Prop({ default: 0, index: -1 })
  total_xp: number;

  @Prop({ default: 0 })
  weekly_xp: number;

  @Prop({ default: 0 })
  monthly_xp: number;

  @Prop({ default: 1 })
  level: number;

  @Prop({ default: 0, index: -1 })
  current_streak: number;

  @Prop({ default: 0 })
  longest_streak: number;

  @Prop({ default: 2 })
  streak_freezes_left: number;

  @Prop({ default: 0 })
  gems: number;

  @Prop({ required: false })
  last_active_date?: Date;

  @Prop({ required: false })
  last_streak_date?: string; // YYYY-MM-DD để so sánh ngày chính xác

  @Prop({ default: 'BRONZE' })
  league: string; // BRONZE, SILVER, GOLD, PLATINUM, DIAMOND, MASTER

  @Prop({ type: [UnlockedBadge], default: [] })
  unlocked_badges: UnlockedBadge[];

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const UserGamificationSchema = SchemaFactory.createForClass(UserGamification);
UserGamificationSchema.plugin(softDeletePlugin);
UserGamificationSchema.index({ total_xp: -1 });
UserGamificationSchema.index({ weekly_xp: -1 });
UserGamificationSchema.index({ current_streak: -1 });
