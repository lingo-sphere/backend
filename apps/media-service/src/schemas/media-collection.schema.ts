/**
 * @file media-collection.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể media-collection
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type MediaCollectionDocument = MediaCollection & Document;
export type MediaCollectionModel = SoftDeleteModel<MediaCollectionDocument>;

@Schema({
  collection: 'media_collections',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class MediaCollection {
  @Prop({ required: true })
  name: string;

  @Prop({ required: false, index: true })
  slug?: string;

  @Prop({ required: false })
  description?: string;

  @Prop({ required: true, index: true })
  collection_type: string;

  @Prop({ required: false, index: true })
  reference_id?: string;

  @Prop({ required: false })
  cover_media_id?: string;

  @Prop({ default: 0 })
  total_files: number;

  @Prop({ default: 0 })
  total_size_bytes: number;

  @Prop({ default: true })
  is_public: boolean;

  @Prop({ default: true })
  is_active: boolean;

  @Prop({ type: [String], default: [] })
  tags: string[];

  @Prop({ type: Object, default: {} })
  metadata: Record<string, any>;

  @Prop({ required: false })
  created_by?: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const MediaCollectionSchema = SchemaFactory.createForClass(MediaCollection);
MediaCollectionSchema.plugin(softDeletePlugin);
