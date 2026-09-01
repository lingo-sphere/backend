/**
 * @file storage-statistic.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể storage-statistic
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type StorageStatisticDocument = StorageStatistic & Document;
export type StorageStatisticModel = SoftDeleteModel<StorageStatisticDocument>;

@Schema({
  collection: 'storage_statistics',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class StorageStatistic {
  @Prop({ required: true, index: true })
  date: string;

  @Prop({ required: true, default: 'DAILY' })
  period_type: string;

  @Prop({ default: 0 })
  total_files: number;

  @Prop({ default: 0 })
  total_size_bytes: number;

  @Prop({ type: Object, default: {} })
  by_owner_type: Record<string, any>;

  @Prop({ type: Object, default: {} })
  by_content_type: Record<string, any>;

  @Prop({ type: Object, default: {} })
  by_user_content_type: Record<string, any>;

  @Prop({ type: Object, default: {} })
  by_mime_type: Record<string, any>;

  @Prop({ default: 0 })
  new_files: number;

  @Prop({ default: 0 })
  new_size_bytes: number;

  @Prop({ default: 0 })
  deleted_files: number;

  @Prop({ default: 0 })
  deleted_size_bytes: number;

  @Prop({ default: 0 })
  total_requests: number;

  @Prop({ default: 0 })
  total_bandwidth_bytes: number;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const StorageStatisticSchema = SchemaFactory.createForClass(StorageStatistic);
StorageStatisticSchema.plugin(softDeletePlugin);
StorageStatisticSchema.index({ date: 1, period_type: 1 }, { unique: true });
