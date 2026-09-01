/**
 * @file user-learning-setting.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể user-learning-setting
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type UserLearningSettingDocument = UserLearningSetting & Document;
export type UserLearningSettingModel = SoftDeleteModel<UserLearningSettingDocument>;

@Schema({
  collection: 'user_learning_settings',
  timestamps: { createdAt: false, updatedAt: 'updated_at' },
})
export class UserLearningSetting {
  @Prop({ required: true, unique: true, index: true })
  user_id: string;

  @Prop({ default: 20 })
  daily_new_cards_limit: number;

  @Prop({ default: 100 })
  daily_review_limit: number;

  @Prop({ default: 20 })
  cards_per_session: number;

  @Prop({ default: 15 })
  session_duration_minutes: number;

  @Prop({ type: [String], default: ['FLASHCARD', 'QUIZ'] })
  preferred_review_modes: string[];

  @Prop({ default: true })
  show_examples_first: boolean;

  @Prop({ default: false })
  auto_play_audio: boolean;

  @Prop({ default: 'us' })
  preferred_voice: string;

  @Prop({ default: 1.0 })
  speech_rate: number;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const UserLearningSettingSchema = SchemaFactory.createForClass(UserLearningSetting);
UserLearningSettingSchema.plugin(softDeletePlugin);
