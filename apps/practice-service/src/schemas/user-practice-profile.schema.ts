/**
 * @file user-practice-profile.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể user-practice-profile
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type UserPracticeProfileDocument = UserPracticeProfile & Document;
export type UserPracticeProfileModel = SoftDeleteModel<UserPracticeProfileDocument>;

@Schema({
  collection: 'user_practice_profile',
  timestamps: { createdAt: 'created_at', updatedAt: 'last_updated' },
})
export class UserPracticeProfile {
  @Prop({ required: true, unique: true, index: true })
  user_id: string;

  @Prop({ default: 0 })
  total_sessions: number;

  @Prop({ default: 0 })
  total_time_minutes: number;

  @Prop({ default: 0 })
  total_questions_attempted: number;

  @Prop({ default: 0 })
  overall_accuracy: number;

  @Prop({ type: Object, default: {} })
  skills: Record<string, any>;

  @Prop({ required: false, default: 'B1' })
  estimated_cefr?: string;

  @Prop({ type: [String], default: [] })
  strengths: string[];

  @Prop({ type: [String], default: [] })
  weaknesses: string[];

  @Prop({ type: Object, default: {} })
  topic_performance: Record<string, any>;

  @Prop({ type: Object, default: {} })
  vocabulary_stats: Record<string, any>;

  @Prop({ required: false })
  last_activity_date?: string;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const UserPracticeProfileSchema = SchemaFactory.createForClass(UserPracticeProfile);
UserPracticeProfileSchema.plugin(softDeletePlugin);
