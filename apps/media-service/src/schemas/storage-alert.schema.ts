/**
 * @file storage-alert.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể storage-alert
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type StorageAlertDocument = StorageAlert & Document;
export type StorageAlertModel = SoftDeleteModel<StorageAlertDocument>;

export enum StorageAlertType {
  QUOTA_WARNING = 'QUOTA_WARNING',
  QUOTA_EXCEEDED = 'QUOTA_EXCEEDED',
  STORAGE_ERROR = 'STORAGE_ERROR',
}

@Schema({
  collection: 'storage_alerts',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class StorageAlert {
  @Prop({ required: true, enum: StorageAlertType, index: true })
  alert_type: string;

  @Prop({ required: true, default: 'MEDIUM' })
  severity: string;

  @Prop({ required: false })
  owner_type?: string;

  @Prop({ required: false, index: true })
  owner_id?: string;

  @Prop({ default: 80 })
  threshold_percent: number;

  @Prop({ default: 0 })
  current_percent: number;

  @Prop({ required: true })
  message: string;

  @Prop({ required: true, default: 'ACTIVE', index: true })
  status: string;

  @Prop({ required: false })
  acknowledged_by?: string;

  @Prop({ required: false })
  acknowledged_at?: Date;

  @Prop({ required: false })
  resolved_by?: string;

  @Prop({ required: false })
  resolved_at?: Date;

  @Prop({ required: false })
  resolution_notes?: string;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const StorageAlertSchema = SchemaFactory.createForClass(StorageAlert);
StorageAlertSchema.plugin(softDeletePlugin);
