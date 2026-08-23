import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type UserDailyActivityDocument = UserDailyActivity & Document;
export type UserDailyActivityModel = SoftDeleteModel<UserDailyActivityDocument>;

@Schema({
  collection: 'user_daily_activities',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class UserDailyActivity {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, index: true })
  date: string; // YYYY-MM-DD

  @Prop({ default: 0 })
  minutes_studied: number;

  @Prop({ default: 0 })
  xp_earned: number;

  @Prop({ default: 0 })
  lessons_completed: number;

  @Prop({ default: 0 })
  practices_completed: number;

  @Prop({ default: 0 })
  exams_completed: number;

  @Prop({ default: 0 })
  vocab_words_learned: number;

  @Prop({ default: false })
  daily_goal_met: boolean;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const UserDailyActivitySchema = SchemaFactory.createForClass(UserDailyActivity);
UserDailyActivitySchema.plugin(softDeletePlugin);
UserDailyActivitySchema.index({ user_id: 1, date: 1 }, { unique: true });
