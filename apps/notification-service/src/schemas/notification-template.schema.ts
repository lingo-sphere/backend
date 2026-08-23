import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type NotificationTemplateDocument = NotificationTemplate & Document;
export type NotificationTemplateModel = SoftDeleteModel<NotificationTemplateDocument>;

@Schema({
  collection: 'notification_templates',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class NotificationTemplate {
  @Prop({ required: true })
  name: string;

  @Prop({ required: true, unique: true, index: true })
  template_code: string;

  @Prop({ required: true, index: true })
  notification_type: string;

  @Prop({ required: true, default: 'SYSTEM', index: true })
  notification_category: string;

  @Prop({ required: true, default: 'USER' })
  recipient_type: string; // USER, ADMIN

  @Prop({ required: true })
  title_template_en: string;

  @Prop({ required: false })
  title_template_vi?: string;

  @Prop({ required: true })
  content_template_en: string;

  @Prop({ required: false })
  content_template_vi?: string;

  @Prop({ type: [String], default: [] })
  variables: string[]; // ['name', 'streak_days', 'score']

  @Prop({ type: Object, default: {} })
  example_data: Record<string, any>;

  @Prop({ type: [String], default: ['IN_APP'] })
  default_channels: string[]; // IN_APP, PUSH, EMAIL, SMS

  @Prop({ default: 'NORMAL' })
  default_priority: string;

  @Prop({ default: true })
  is_active: boolean;

  @Prop({ type: Object, default: {} })
  filter_conditions: Record<string, any>;

  @Prop({ required: false })
  cron_expression?: string;

  @Prop({ required: false, default: 'IMMEDIATE' })
  schedule_type?: string; // IMMEDIATE, SCHEDULED, RECURRING

  @Prop({ default: false })
  ab_test_enabled: boolean;

  @Prop({ type: [Object], default: [] })
  ab_variants: any[];

  @Prop({ required: false })
  created_by?: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const NotificationTemplateSchema = SchemaFactory.createForClass(NotificationTemplate);
NotificationTemplateSchema.plugin(softDeletePlugin);
