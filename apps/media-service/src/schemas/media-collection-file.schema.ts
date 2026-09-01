/**
 * @file media-collection-file.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể media-collection-file
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type MediaCollectionFileDocument = MediaCollectionFile & Document;
export type MediaCollectionFileModel = SoftDeleteModel<MediaCollectionFileDocument>;

@Schema({
  collection: 'media_collection_files',
  timestamps: { createdAt: 'added_at', updatedAt: false },
})
export class MediaCollectionFile {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'MediaCollection', index: true })
  collection_id: string;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'MediaFile', index: true })
  media_id: string;

  @Prop({ default: 0 })
  order_index: number;

  @Prop({ required: false })
  added_by?: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const MediaCollectionFileSchema = SchemaFactory.createForClass(MediaCollectionFile);
MediaCollectionFileSchema.plugin(softDeletePlugin);
MediaCollectionFileSchema.index({ collection_id: 1, media_id: 1 }, { unique: true });
