/**
 * @file admin-notification.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể admin-notification
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type AdminNotificationDocument = AdminNotification & Document;
export type AdminNotificationModel = SoftDeleteModel<AdminNotificationDocument>;

@Schema({
  collection: 'admin_notifications',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class AdminNotification {
  @Prop({ required: true, index: true })
  admin_id: string;

  @Prop({ required: true, default: 'ADMIN', index: true })
  admin_role: string;

  @Prop({ required: true, index: true })
  category: string;

  @Prop({ required: true })
  title: string;

  @Prop({ required: true })
  content: string;

  @Prop({ required: false })
  source_type?: string;

  @Prop({ required: false })
  source_id?: string;

  @Prop({ required: false })
  action_url?: string;

  @Prop({ default: 'NORMAL' })
  priority: string;

  @Prop({ required: true, default: 'UNREAD', index: true })
  status: string;

  @Prop({ required: false })
  read_at?: Date;

  @Prop({ required: false })
  action_taken_by?: string;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const AdminNotificationSchema = SchemaFactory.createForClass(AdminNotification);
AdminNotificationSchema.plugin(softDeletePlugin);
