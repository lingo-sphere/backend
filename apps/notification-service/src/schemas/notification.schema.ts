import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type NotificationDocument = Notification & Document;

@Schema({
  collection: 'notifications',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class Notification {
  @Prop({ required: true, index: true })
  recipient_id: string;

  @Prop({ required: true })
  recipient_type: string;

  @Prop({ required: true })
  notification_type: string;

  @Prop({ type: [String], required: true, default: [] })
  channels: string[];

  @Prop({ required: true })
  title: string;

  @Prop({ required: false })
  title_vi: string;

  @Prop({ required: true })
  content: string;

  @Prop({ required: false })
  content_vi: string;

  @Prop({ type: Object, required: false })
  data: Record<string, any>;

  @Prop({ default: 'NORMAL' })
  priority: string;

  @Prop({ default: false })
  is_read: boolean;

  @Prop({ required: false })
  read_at: Date;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const NotificationSchema = SchemaFactory.createForClass(Notification);
NotificationSchema.plugin(softDeletePlugin);
