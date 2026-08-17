import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type MediaCollectionDocument = MediaCollection & Document;

@Schema({
  collection: 'media_collections',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class MediaCollection {
  @Prop({ required: true })
  name: string;

  @Prop({ required: false, index: true })
  slug: string;

  @Prop({ required: false })
  description: string;

  @Prop({ required: true })
  collection_type: string;

  @Prop({ default: 0 })
  total_files: number;

  @Prop({ default: true })
  is_public: boolean;

  @Prop({ default: true })
  is_active: boolean;

  @Prop({ type: [String], default: [] })
  tags: string[];

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const MediaCollectionSchema = SchemaFactory.createForClass(MediaCollection);
MediaCollectionSchema.plugin(softDeletePlugin);
