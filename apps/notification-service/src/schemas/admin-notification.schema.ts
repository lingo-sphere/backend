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

  @Prop({ required: true, default: 'SUPER_ADMIN', index: true })
  admin_role: string; // SUPER_ADMIN, CONTENT_ADMIN, SUPPORT_ADMIN

  @Prop({ required: true, index: true })
  category: string; // USER_REPORT, CONTENT_FLAG, PAYMENT, SYSTEM, SECURITY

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
  status: string; // UNREAD, READ, RESOLVED, DISMISSED

  @Prop({ required: false })
  read_at?: Date;

  @Prop({ required: false })
  action_taken_by?: string;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const AdminNotificationSchema = SchemaFactory.createForClass(AdminNotification);
AdminNotificationSchema.plugin(softDeletePlugin);
