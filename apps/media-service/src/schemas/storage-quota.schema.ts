/**
 * @file storage-quota.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể storage-quota
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type StorageQuotaDocument = StorageQuota & Document;
export type StorageQuotaModel = SoftDeleteModel<StorageQuotaDocument>;

@Schema({
  collection: 'storage_quotas',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class StorageQuota {
  @Prop({ required: true, default: 'USER', index: true })
  owner_type: string;

  @Prop({ required: true, index: true })
  owner_id: string;

  @Prop({ required: false })
  subscription_id?: string;

  @Prop({ required: false })
  subscription_plan_id?: string;

  @Prop({ default: 100 * 1024 * 1024 })
  plan_max_storage_bytes: number;

  @Prop({ default: 50 })
  plan_max_files: number;

  @Prop({ required: false })
  override_max_storage_bytes?: number;

  @Prop({ required: false })
  override_expires_at?: Date;

  @Prop({ required: false })
  override_reason?: string;

  @Prop({ required: false })
  override_by?: string;

  @Prop({ default: 0 })
  current_storage_bytes: number;

  @Prop({ default: 0 })
  current_files: number;

  @Prop({ type: Object, default: {} })
  usage_by_type: Record<string, number>;

  @Prop({ default: 80 })
  warning_threshold_percent: number;

  @Prop({ required: false })
  last_warning_sent_at?: Date;

  @Prop({ default: true })
  is_active: boolean;

  @Prop({ required: false })
  last_synced_at?: Date;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const StorageQuotaSchema = SchemaFactory.createForClass(StorageQuota);
StorageQuotaSchema.plugin(softDeletePlugin);
StorageQuotaSchema.index({ owner_type: 1, owner_id: 1 }, { unique: true });
