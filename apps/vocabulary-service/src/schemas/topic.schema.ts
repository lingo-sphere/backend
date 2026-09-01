/**
 * @file topic.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể topic
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type TopicDocument = Topic & Document;
export type TopicModel = SoftDeleteModel<TopicDocument>;

@Schema({
  collection: 'topics',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class Topic {
  @Prop({ required: true })
  name_en: string;

  @Prop({ required: true })
  name_vi: string;

  @Prop({ required: false, unique: true, sparse: true, index: true })
  slug?: string;

  @Prop({ required: false })
  description_en?: string;

  @Prop({ required: false })
  description_vi?: string;

  @Prop({ required: false, type: MongooseSchema.Types.ObjectId, ref: 'Topic' })
  parent_topic_id?: string;

  @Prop({ required: false, default: 'VOCABULARY' })
  topic_type?: string;

  @Prop({ required: false, default: 'A1' })
  cefr_level?: string;

  @Prop({ required: false })
  icon_url?: string;

  @Prop({ required: false })
  cover_image_url?: string;

  @Prop({ default: false })
  is_featured: boolean;

  @Prop({ default: 0 })
  display_order: number;

  @Prop({ default: 0 })
  lexical_count: number;

  @Prop({ default: 'ACTIVE', index: true })
  status: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const TopicSchema = SchemaFactory.createForClass(Topic);
TopicSchema.plugin(softDeletePlugin);
