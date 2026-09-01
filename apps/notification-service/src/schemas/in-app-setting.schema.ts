/**
 * @file in-app-setting.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể in-app-setting
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type InAppSettingDocument = InAppSetting & Document;
export type InAppSettingModel = SoftDeleteModel<InAppSettingDocument>;

@Schema({
  collection: 'in_app_settings',
  timestamps: { createdAt: false, updatedAt: 'updated_at' },
})
export class InAppSetting {
  @Prop({ required: true, unique: true, index: true })
  user_id: string;

  @Prop({ default: 'TOP' })
  position: string;

  @Prop({ default: 'CARD' })
  display_style: string;

  @Prop({ default: 5 })
  max_visible: number;

  @Prop({ default: true })
  sound_enabled: boolean;

  @Prop({ default: 'DEFAULT' })
  sound_type: string;

  @Prop({ default: true })
  animation_enabled: boolean;

  @Prop({ default: true })
  badge_count_visible: boolean;

  @Prop({ default: true })
  show_preview: boolean;

  @Prop({ type: [String], default: [] })
  filter_categories: string[];

  @Prop({ default: false })
  hide_read_notifications: boolean;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const InAppSettingSchema = SchemaFactory.createForClass(InAppSetting);
InAppSettingSchema.plugin(softDeletePlugin);
