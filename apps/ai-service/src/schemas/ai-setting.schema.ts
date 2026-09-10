/**
 * @file ai-setting.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu cấu hình hệ thống AI
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type AiSettingDocument = AiSetting & Document;

@Schema({
  collection: 'ai_settings',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class AiSetting {
  @Prop({ required: true, unique: true, index: true })
  key: string;

  @Prop({ required: true })
  value: string;

  @Prop({ required: false })
  description?: string;

  @Prop({ required: false })
  updated_by?: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;

  created_at?: Date;

  updated_at?: Date;
}

export const AiSettingSchema = SchemaFactory.createForClass(AiSetting);
AiSettingSchema.plugin(softDeletePlugin);
