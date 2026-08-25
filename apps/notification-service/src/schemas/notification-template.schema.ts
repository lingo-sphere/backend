import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type NotificationTemplateDocument = NotificationTemplate & Document;
export type NotificationTemplateModel = SoftDeleteModel<NotificationTemplateDocument>;

export interface AbVariantItem {
  variant_key: string;
  title_template: string;
  body_template: string;
  traffic_percentage: number;
}

@Schema({
  collection: 'notification_templates',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class NotificationTemplate {
  @Prop({ required: true, unique: true, index: true })
  code: string; // e.g. STREAK_REMINDER_EVENING, INACTIVE_3_DAYS

  @Prop({ required: true })
  name: string;

  @Prop({ required: true })
  category: string; // PRACTICE, SYSTEM, MARKETING, ACCOUNT

  @Prop({ required: false })
  description?: string;

  @Prop({ required: true })
  title_template: string; // "Đừng để mất chuỗi {{streak}} ngày!"

  @Prop({ required: true })
  body_template: string; // "Bạn chỉ cần 5 phút để hoàn thành mục tiêu hôm nay."

  @Prop({ required: false })
  html_template?: string; // Dùng cho Email

  @Prop({ type: [String], default: [] })
  variables: string[]; // ['name', 'streak_days', 'score']

  @Prop({ type: Object, default: {} })
  example_data: Record<string, string | number>;

  @Prop({ type: [String], default: ['IN_APP'] })
  default_channels: string[]; // IN_APP, PUSH, EMAIL, SMS

  @Prop({ default: 'NORMAL' })
  default_priority: string;

  @Prop({ default: true })
  is_active: boolean;

  @Prop({ type: Object, default: {} })
  filter_conditions: Record<string, unknown>;

  @Prop({ required: false })
  cron_expression?: string;

  @Prop({ required: false, default: 'IMMEDIATE' })
  schedule_type?: string; // IMMEDIATE, SCHEDULED, RECURRING

  @Prop({ default: false })
  ab_test_enabled: boolean;

  @Prop({ type: [Object], default: [] })
  ab_variants: AbVariantItem[];

  @Prop({ required: false })
  created_by?: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const NotificationTemplateSchema = SchemaFactory.createForClass(NotificationTemplate);
NotificationTemplateSchema.plugin(softDeletePlugin);
