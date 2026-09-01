/**
 * @file user-notification-preference.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể user-notification-preference
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type UserNotificationPreferenceDocument = UserNotificationPreference & Document;
export type UserNotificationPreferenceModel = SoftDeleteModel<UserNotificationPreferenceDocument>;

@Schema({
  collection: 'user_notification_preferences',
  timestamps: { createdAt: false, updatedAt: 'updated_at' },
})
export class UserNotificationPreference {
  @Prop({ required: true, unique: true, index: true })
  user_id: string;

  @Prop({ default: true })
  all_notifications_enabled: boolean;

  @Prop({ default: false })
  marketing_enabled: boolean;

  @Prop({ type: Object, default: {} })
  category_settings: Record<string, boolean>;

  @Prop({ default: false })
  quiet_hours_enabled: boolean;

  @Prop({ required: false, default: '22:00' })
  quiet_hours_start?: string;

  @Prop({ required: false, default: '07:00' })
  quiet_hours_end?: string;

  @Prop({ default: 'Asia/Ho_Chi_Minh' })
  timezone: string;

  @Prop({ default: false })
  disable_weekends: boolean;

  @Prop({ default: 'vi' })
  preferred_language: string;

  @Prop({ default: true })
  email_enabled: boolean;

  @Prop({ default: 'INSTANT' })
  email_frequency: string;

  @Prop({ default: false })
  sms_enabled: boolean;

  @Prop({ default: true })
  push_enabled: boolean;

  @Prop({ type: Object, default: {} })
  notification_type_settings: Record<string, boolean>;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const UserNotificationPreferenceSchema = SchemaFactory.createForClass(UserNotificationPreference);
UserNotificationPreferenceSchema.plugin(softDeletePlugin);
