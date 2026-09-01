/**
 * @file notification-queue.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể notification-queue
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type NotificationQueueDocument = NotificationQueue & Document;
export type NotificationQueueModel = SoftDeleteModel<NotificationQueueDocument>;

@Schema({
  collection: 'notification_queue',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class NotificationQueue {
  @Prop({ required: true, index: true })
  notification_id: string;

  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, index: true })
  channel: string;

  @Prop({ required: true, default: 'PENDING', index: true })
  status: string;

  @Prop({ default: 0 })
  priority: number;

  @Prop({ default: 0 })
  attempts: number;

  @Prop({ required: false })
  scheduled_at?: Date;

  @Prop({ required: false })
  processed_at?: Date;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const NotificationQueueSchema = SchemaFactory.createForClass(NotificationQueue);
NotificationQueueSchema.plugin(softDeletePlugin);
