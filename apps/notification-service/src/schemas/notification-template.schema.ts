import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type NotificationTemplateDocument = NotificationTemplate & Document;

@Schema({
  collection: 'notification_templates',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class NotificationTemplate {
  @Prop({ required: true })
  name: string;

  @Prop({ required: true, unique: true, index: true })
  template_code: string;

  @Prop({ required: true })
  notification_type: string;

  @Prop({ required: true })
  title_en: string;

  @Prop({ required: false })
  title_vi: string;

  @Prop({ required: true })
  content_en: string;

  @Prop({ required: false })
  content_vi: string;

  @Prop({ type: [String], default: [] })
  variables: string[];

  @Prop({ default: true })
  is_active: boolean;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const NotificationTemplateSchema = SchemaFactory.createForClass(NotificationTemplate);
NotificationTemplateSchema.plugin(softDeletePlugin);
