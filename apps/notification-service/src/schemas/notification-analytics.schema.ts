/**
 * @file notification-analytics.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể notification-analytics
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type NotificationAnalyticsDocument = NotificationAnalytics & Document;
export type NotificationAnalyticsModel = SoftDeleteModel<NotificationAnalyticsDocument>;

@Schema({
  collection: 'notification_analytics',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class NotificationAnalytics {
  @Prop({ required: true, index: true })
  date: string;

  @Prop({ required: true, default: 'DAILY' })
  period_type: string;

  @Prop({ default: 0 })
  total_sent: number;

  @Prop({ default: 0 })
  total_delivered: number;

  @Prop({ default: 0 })
  total_read: number;

  @Prop({ default: 0 })
  total_clicked: number;

  @Prop({ default: 0 })
  total_failed: number;

  @Prop({ type: Object, default: {} })
  by_channel: Record<string, any>;

  @Prop({ type: Object, default: {} })
  by_category: Record<string, any>;

  @Prop({ default: 0 })
  delivery_rate: number;

  @Prop({ default: 0 })
  open_rate: number;

  @Prop({ default: 0 })
  total_cost_usd: number;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const NotificationAnalyticsSchema = SchemaFactory.createForClass(NotificationAnalytics);
NotificationAnalyticsSchema.plugin(softDeletePlugin);
NotificationAnalyticsSchema.index({ date: 1, period_type: 1 }, { unique: true });
