/**
 * @file user-vocabulary-item.schema.ts
 * @description Schema Mongoose cho collection user_vocabulary_items
 * Lưu trữ trạng thái saved của từng meaning riêng biệt
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SpeakingWordSource } from '@libs/common/src/utils/speaking-vocabulary.util';

export type UserVocabularyItemDocument = UserVocabularyItem & Document;

@Schema({
  collection: 'user_vocabulary_items',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class UserVocabularyItem {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, type: String, ref: 'Vocabulary', index: true })
  lexical_item_id: string;

  @Prop({ required: true, min: 0 })
  meaning_index: number;

  @Prop({ default: Date.now })
  saved_at: Date;

  @Prop({ type: [Object], default: [] })
  // Legacy field name; source_kind distinguishes Writing and Speaking privately.
  speaking_sources?: SpeakingWordSource[];
}

export const UserVocabularyItemSchema = SchemaFactory.createForClass(UserVocabularyItem);

// Unique compound index: (user_id, lexical_item_id, meaning_index)
UserVocabularyItemSchema.index(
  { user_id: 1, lexical_item_id: 1, meaning_index: 1 },
  { unique: true }
);

// Index for fetching saved items by user, sorted by saved_at
UserVocabularyItemSchema.index({ user_id: 1, saved_at: -1 });
UserVocabularyItemSchema.index({ user_id: 1, 'speaking_sources.source_key': 1 });

// Index for checking if a specific meaning is saved
UserVocabularyItemSchema.index({ user_id: 1, lexical_item_id: 1 });
