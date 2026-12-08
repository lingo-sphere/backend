// Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể user-setting.

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type UserSettingDocument = UserSetting & Document;
export type UserSettingModel = SoftDeleteModel<UserSettingDocument>;

@Schema({
  collection: 'user_settings',
  timestamps: { createdAt: false, updatedAt: 'updated_at' },
})
export class UserSetting {
  @Prop({ required: true, unique: true, index: true })
  user_id: string;

  @Prop({ required: false, default: null })
  reminder_time?: string;

  @Prop({ type: [String], default: [] })
  reminder_days: string[];

  @Prop({ default: false })
  is_reminder_enabled: boolean;

  @Prop({ default: 30 })
  study_duration_minutes: number;

  @Prop({ default: true })
  is_email_notification_enabled: boolean;

  @Prop({ default: true })
  is_push_notification_enabled: boolean;

  @Prop({ default: true })
  sound_effects_enabled: boolean;

  @Prop({ default: true })
  auto_play_audio: boolean;

  @Prop({ default: 'Asia/Ho_Chi_Minh' })
  reminder_timezone: string;

  @Prop({ default: false })
  dark_mode_enabled: boolean;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const UserSettingSchema = SchemaFactory.createForClass(UserSetting);
UserSettingSchema.plugin(softDeletePlugin);
