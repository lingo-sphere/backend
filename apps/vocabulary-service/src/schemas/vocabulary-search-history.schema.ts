/**
 * @file vocabulary-search-history.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể vocabulary-search-history
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type VocabularySearchHistoryDocument = VocabularySearchHistory & Document;
export type VocabularySearchHistoryModel = SoftDeleteModel<VocabularySearchHistoryDocument>;

@Schema({
  collection: 'vocabulary_search_history',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class VocabularySearchHistory {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, index: true })
  search_query: string;

  @Prop({ default: 0 })
  results_count: number;

  @Prop({ required: false, type: MongooseSchema.Types.ObjectId, ref: 'LexicalItem' })
  clicked_item_id?: string;

  @Prop({ required: false, default: 'EXACT' })
  search_type?: string;

  @Prop({ required: false })
  device_type?: string;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const VocabularySearchHistorySchema = SchemaFactory.createForClass(VocabularySearchHistory);
VocabularySearchHistorySchema.plugin(softDeletePlugin);
VocabularySearchHistorySchema.index({ user_id: 1, created_at: -1 });
