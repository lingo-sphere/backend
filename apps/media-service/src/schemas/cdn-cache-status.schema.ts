/**
 * @file cdn-cache-status.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể cdn-cache-status
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type CdnCacheStatusDocument = CdnCacheStatus & Document;
export type CdnCacheStatusModel = SoftDeleteModel<CdnCacheStatusDocument>;

@Schema({
  collection: 'cdn_cache_status',
  timestamps: { createdAt: false, updatedAt: 'updated_at' },
})
export class CdnCacheStatus {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'MediaFile', unique: true, index: true })
  media_id: string;

  @Prop({ required: true })
  storage_key: string;

  @Prop({ default: true, index: true })
  is_cached: boolean;

  @Prop({ required: false, default: 'CLOUDFLARE_EDGE' })
  cache_location?: string;

  @Prop({ required: false, default: 'STANDARD' })
  cache_tier?: string;

  @Prop({ default: () => new Date() })
  cached_at: Date;

  @Prop({ required: false })
  cache_expires_at?: Date;

  @Prop({ default: 0 })
  cache_hit_count: number;

  @Prop({ default: () => new Date() })
  last_accessed_at: Date;

  @Prop({ default: false })
  is_preloaded: boolean;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const CdnCacheStatusSchema = SchemaFactory.createForClass(CdnCacheStatus);
CdnCacheStatusSchema.plugin(softDeletePlugin);
