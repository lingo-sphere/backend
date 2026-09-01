/**
 * @file notification-campaign.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể notification-campaign
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type NotificationCampaignDocument = NotificationCampaign & Document;
export type NotificationCampaignModel = SoftDeleteModel<NotificationCampaignDocument>;

@Schema({
  collection: 'notification_campaigns',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class NotificationCampaign {
  @Prop({ required: true })
  name: string;

  @Prop({ required: false })
  description?: string;

  @Prop({ required: false })
  created_by?: string;

  @Prop({ required: true, default: 'BROADCAST', index: true })
  campaign_type: string;

  @Prop({ required: false, default: 'MARKETING' })
  notification_category?: string;

  @Prop({ type: Object, default: {} })
  segment_criteria: Record<string, unknown>;

  @Prop({ required: false, type: MongooseSchema.Types.ObjectId, ref: 'NotificationTemplate' })
  template_id?: string;

  @Prop({ type: Object, default: {} })
  custom_content?: Record<string, unknown>;

  @Prop({ type: [String], default: ['IN_APP'] })
  channels: string[];

  @Prop({ required: true, default: 'IMMEDIATE' })
  schedule_type: string;

  @Prop({ required: false, index: true })
  scheduled_at?: Date;

  @Prop({ required: true, default: 'DRAFT', index: true })
  status: string;

  @Prop({ default: 0 })
  target_count: number;

  @Prop({ default: 0 })
  sent_count: number;

  @Prop({ default: 0 })
  delivered_count: number;

  @Prop({ default: 0 })
  opened_count: number;

  @Prop({ default: 0 })
  clicked_count: number;

  @Prop({ default: false })
  ab_test_enabled: boolean;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const NotificationCampaignSchema = SchemaFactory.createForClass(NotificationCampaign);
NotificationCampaignSchema.plugin(softDeletePlugin);
