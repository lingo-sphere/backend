/**
 * @file notification-delivery-log.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể notification-delivery-log
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type NotificationDeliveryLogDocument = NotificationDeliveryLog & Document;
export type NotificationDeliveryLogModel = SoftDeleteModel<NotificationDeliveryLogDocument>;

@Schema({
  collection: 'notification_delivery_log',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class NotificationDeliveryLog {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'Notification', index: true })
  notification_id: string;

  @Prop({ required: false, index: true })
  user_id?: string;

  @Prop({ required: true, index: true })
  channel: string;

  @Prop({ required: true, default: 'DELIVERED', index: true })
  status: string;

  @Prop({ default: () => new Date() })
  sent_at: Date;

  @Prop({ required: false })
  delivered_at?: Date;

  @Prop({ required: false })
  read_at?: Date;

  @Prop({ required: false })
  provider?: string;

  @Prop({ required: false })
  error_code?: string;

  @Prop({ required: false })
  error_message?: string;

  @Prop({ default: 0 })
  cost_usd: number;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const NotificationDeliveryLogSchema = SchemaFactory.createForClass(NotificationDeliveryLog);
NotificationDeliveryLogSchema.plugin(softDeletePlugin);
