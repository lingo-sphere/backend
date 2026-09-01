/**
 * @file ai-cache.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể ai-cache
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type AiCacheDocument = AiCache & Document;

export enum AiCacheType {
  TRANSLATION = 'TRANSLATION',
  EVALUATION = 'EVALUATION',
  EXPLANATION = 'EXPLANATION',
  CONTEXT = 'CONTEXT',
  RECOMMENDATION = 'RECOMMENDATION',
}

@Schema({
  collection: 'ai_cache',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class AiCache {
  @Prop({ required: true, unique: true, index: true })
  cache_key: string;

  @Prop({ required: true, enum: AiCacheType, index: true })
  cache_type: string;

  @Prop({ required: true, index: true })
  request_hash: string;

  @Prop({ type: Object, required: false })
  request_data: Record<string, any>;

  @Prop({ type: Object, required: true })
  response_data: Record<string, any>;

  @Prop({ required: true, default: 86400 })
  ttl_seconds: number;

  @Prop({ required: false, index: true })
  expires_at: Date;

  @Prop({ default: 1 })
  hit_count: number;

  @Prop({ default: () => new Date() })
  last_hit_at: Date;

  @Prop({ default: true })
  is_active: boolean;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const AiCacheSchema = SchemaFactory.createForClass(AiCache);
AiCacheSchema.plugin(softDeletePlugin);
AiCacheSchema.index({ cache_type: 1, expires_at: 1 });
