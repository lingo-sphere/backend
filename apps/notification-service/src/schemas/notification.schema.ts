// Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể thông báo trong ứng dụng.

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type NotificationDocument = Notification & Document;
export type NotificationModel = SoftDeleteModel<NotificationDocument>;

export enum NotificationCategory {
  AUTH = 'AUTH',
  USER = 'USER',
  SUBSCRIPTION = 'SUBSCRIPTION',
  VOCABULARY = 'VOCABULARY',
  PRACTICE = 'PRACTICE',
  EXAM = 'EXAM',
  COURSE = 'COURSE',
  AI = 'AI',
  GAMIFICATION = 'GAMIFICATION',
  MARKETING = 'MARKETING',
  SYSTEM = 'SYSTEM',
}

@Schema({
  collection: 'notifications',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class Notification {
  @Prop({ required: true, index: true })
  recipient_id: string;

  @Prop({ required: true, default: 'USER', index: true })
  recipient_type: string;

  @Prop({ required: true, index: true })
  notification_type: string;

  @Prop({
    required: false,
    enum: NotificationCategory,
    default: NotificationCategory.SYSTEM,
    index: true,
  })
  notification_category: string;

  @Prop({ type: [String], required: true, default: ['IN_APP'] })
  channels: string[];

  @Prop({ required: true })
  title: string;

  @Prop({ required: false })
  title_vi?: string;

  @Prop({ required: true })
  content: string;

  @Prop({ required: false })
  content_vi?: string;

  @Prop({ type: Object, default: {} })
  data: Record<string, unknown>;

  @Prop({ required: false, default: 'NAVIGATE' })
  action_type?: string;

  @Prop({ required: false })
  action_url?: string;

  @Prop({ type: Object, default: {} })
  action_params?: Record<string, unknown>;

  @Prop({ required: false })
  action_label?: string;

  @Prop({ required: false })
  action_label_vi?: string;

  @Prop({ required: false, index: true })
  source_service?: string;

  @Prop({ required: false })
  source_type?: string;

  @Prop({ required: false })
  source_id?: string;

  @Prop({ default: 'NORMAL', index: true })
  priority: string;

  @Prop({ default: false, index: true })
  is_pinned: boolean;

  @Prop({ type: Date, required: false, default: null })
  pinned_at?: Date | null;

  @Prop({ type: Object, default: {} })
  delivery_status: Record<string, unknown>;

  @Prop({ default: false, index: true })
  is_read: boolean;

  @Prop({ required: false })
  read_at?: Date;

  @Prop({ required: false })
  expires_at?: Date;

  @Prop({ default: false })
  is_expired: boolean;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const NotificationSchema = SchemaFactory.createForClass(Notification);
NotificationSchema.plugin(softDeletePlugin);
NotificationSchema.index({ recipient_id: 1, is_read: 1 });
NotificationSchema.index({ recipient_id: 1, notification_category: 1 });
NotificationSchema.index({
  recipient_id: 1,
  is_pinned: -1,
  pinned_at: -1,
  created_at: -1,
});
