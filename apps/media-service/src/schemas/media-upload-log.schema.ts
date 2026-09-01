/**
 * @file media-upload-log.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể media-upload-log
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type MediaUploadLogDocument = MediaUploadLog & Document;
export type MediaUploadLogModel = SoftDeleteModel<MediaUploadLogDocument>;

@Schema({
  collection: 'upload_logs',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class MediaUploadLog {
  @Prop({ required: false, index: true })
  user_id?: string;

  @Prop({ required: true })
  filename: string;

  @Prop({ default: 0 })
  file_size_bytes: number;

  @Prop({ required: false })
  mime_type?: string;

  @Prop({ required: false })
  storage_key?: string;

  @Prop({ required: false, default: 'DIRECT' })
  upload_method?: string;

  @Prop({ required: false })
  source_context?: string;

  @Prop({ required: false })
  media_owner_type?: string;

  @Prop({ required: true, default: 'SUCCESS', index: true })
  status: string;

  @Prop({ required: false })
  rejection_reason?: string;

  @Prop({ default: 0 })
  upload_duration_ms: number;

  @Prop({ required: false })
  ip_address?: string;

  @Prop({ required: false })
  user_agent?: string;

  @Prop({ required: false })
  device_type?: string;

  @Prop({ required: false })
  batch_id?: string;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const MediaUploadLogSchema = SchemaFactory.createForClass(MediaUploadLog);
MediaUploadLogSchema.plugin(softDeletePlugin);
MediaUploadLogSchema.index({ user_id: 1, status: 1 });
