/**
 * @file lexical-item-topic.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể lexical-item-topic
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type LexicalItemTopicDocument = LexicalItemTopic & Document;
export type LexicalItemTopicModel = SoftDeleteModel<LexicalItemTopicDocument>;

@Schema({
  collection: 'lexical_item_topics',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class LexicalItemTopic {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'LexicalItem', index: true })
  lexical_item_id: string;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'Topic', index: true })
  topic_id: string;

  @Prop({ default: 1.0 })
  relevance_score: number;

  @Prop({ default: false })
  is_primary: boolean;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const LexicalItemTopicSchema = SchemaFactory.createForClass(LexicalItemTopic);
LexicalItemTopicSchema.plugin(softDeletePlugin);
LexicalItemTopicSchema.index({ lexical_item_id: 1, topic_id: 1 }, { unique: true });
