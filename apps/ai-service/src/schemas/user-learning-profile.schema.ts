/**
 * @file user-learning-profile.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể user-learning-profile
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type UserLearningProfileDocument = UserLearningProfile & Document;

@Schema({
  collection: 'user_learning_profiles',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class UserLearningProfile {
  @Prop({ required: true, unique: true, index: true })
  user_id: string;

  @Prop({ required: false, default: 'B1' })
  estimated_level: string;

  @Prop({ required: false, default: '1500-2500 words' })
  vocabulary_range: string;

  @Prop({ type: [String], default: [] })
  strong_topics: string[];

  @Prop({ type: [String], default: [] })
  weak_topics: string[];

  @Prop({ required: false, default: 'VISUAL_AND_PRACTICAL' })
  preferred_learning_style: string;

  @Prop({ type: Object, default: {} })
  communication_preferences: Record<string, any>;

  @Prop({ type: Object, default: { target_toeic: 750, daily_minutes: 30 } })
  goals: Record<string, any>;

  @Prop({ type: [String], default: ['Business', 'Travel', 'Daily Conversations'] })
  interests: string[];

  @Prop({ type: Object, default: {} })
  difficulty_preferences: Record<string, any>;

  @Prop({ type: Object, default: {} })
  feedback_patterns: Record<string, any>;

  @Prop({ default: () => new Date() })
  last_profile_update: Date;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const UserLearningProfileSchema = SchemaFactory.createForClass(UserLearningProfile);
UserLearningProfileSchema.plugin(softDeletePlugin);
