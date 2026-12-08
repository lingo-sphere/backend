// Schema lưu trữ thiết bị đăng ký nhận Push Notification và trạng thái biên lai Expo.

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type DeviceRegistrationDocument = DeviceRegistration & Document;
export type DeviceRegistrationModel =
  SoftDeleteModel<DeviceRegistrationDocument>;

export enum DevicePlatform {
  IOS = 'IOS',
  ANDROID = 'ANDROID',
  WEB = 'WEB',
  DESKTOP = 'DESKTOP',
}

@Schema({
  collection: 'device_registrations',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class DeviceRegistration {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, unique: true, index: true })
  device_id: string;

  @Prop({
    required: true,
    enum: DevicePlatform,
    default: DevicePlatform.WEB,
    index: true,
  })
  platform: string;

  @Prop({ required: false })
  platform_version?: string;

  @Prop({ required: true, index: true })
  push_token: string;

  @Prop({ required: false, default: 'FCM' })
  push_provider?: string;

  @Prop({ required: false })
  token_expires_at?: Date;

  @Prop({ default: true })
  is_token_active: boolean;

  @Prop({
    type: [
      { ticket_id: String, token: String, user_id: String, created_at: Date },
    ],
    default: [],
  })
  push_receipts: {
    ticket_id: string;
    token: string;
    user_id: string;
    created_at: Date;
  }[];

  @Prop({ required: false })
  device_name?: string;

  @Prop({ required: false })
  device_model?: string;

  @Prop({ required: false })
  app_version?: string;

  @Prop({ default: true })
  notifications_enabled: boolean;

  @Prop({ default: false })
  do_not_disturb: boolean;

  @Prop({ default: () => new Date() })
  last_active_at: Date;

  @Prop({ default: 0 })
  notification_count: number;

  @Prop({ default: true, index: true })
  is_active: boolean;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const DeviceRegistrationSchema =
  SchemaFactory.createForClass(DeviceRegistration);
DeviceRegistrationSchema.plugin(softDeletePlugin);
DeviceRegistrationSchema.index({ user_id: 1, is_active: 1 });
