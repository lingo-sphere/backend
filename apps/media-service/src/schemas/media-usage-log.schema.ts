/**
 * @file media-usage-log.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể media-usage-log
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type MediaUsageLogDocument = MediaUsageLog & Document;
export type MediaUsageLogModel = SoftDeleteModel<MediaUsageLogDocument>;

export enum MediaRequestType {
  STREAM = 'STREAM',
  DOWNLOAD = 'DOWNLOAD',
  EMBED = 'EMBED',
}

@Schema({
  collection: 'media_usage_logs',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class MediaUsageLog {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'MediaFile', index: true })
  media_id: string;

  @Prop({ required: false, index: true })
  user_id?: string;

  @Prop({ required: true, enum: MediaRequestType, default: MediaRequestType.STREAM })
  request_type: string;

  @Prop({ required: false })
  source_service?: string;

  @Prop({ required: false })
  source_context?: string;

  @Prop({ required: false })
  content_id?: string;

  @Prop({ default: 200 })
  status_code: number;

  @Prop({ default: 0 })
  response_time_ms: number;

  @Prop({ default: false })
  cache_hit: boolean;

  @Prop({ required: false })
  country_code?: string;

  @Prop({ required: false })
  city?: string;

  @Prop({ required: false })
  device_type?: string;

  @Prop({ required: false })
  os?: string;

  @Prop({ required: false })
  browser?: string;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const MediaUsageLogSchema = SchemaFactory.createForClass(MediaUsageLog);
MediaUsageLogSchema.plugin(softDeletePlugin);
MediaUsageLogSchema.index({ media_id: 1, created_at: -1 });
