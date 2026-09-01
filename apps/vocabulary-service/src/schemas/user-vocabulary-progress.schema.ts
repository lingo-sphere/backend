/**
 * @file user-vocabulary-progress.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể user-vocabulary-progress
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type UserVocabularyProgressDocument = UserVocabularyProgress & Document;
export type UserVocabularyProgressModel = SoftDeleteModel<UserVocabularyProgressDocument>;

export enum VocabProgressStatus {
  NEW = 'NEW',
  LEARNING = 'LEARNING',
  MASTERED = 'MASTERED',
}

@Schema({
  collection: 'user_vocabulary_progress',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class UserVocabularyProgress {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'LexicalItem', index: true })
  lexical_item_id: string;

  @Prop({ required: false, type: MongooseSchema.Types.ObjectId, ref: 'FlashcardDeck', index: true })
  deck_id?: string;

  @Prop({ default: 0 })
  meaning_index: number;

  @Prop({ required: true, enum: VocabProgressStatus, default: VocabProgressStatus.NEW, index: true })
  status: string;

  @Prop({ default: 0 })
  total_reviews: number;

  @Prop({ default: 0 })
  total_correct: number;

  @Prop({ default: 0 })
  total_incorrect: number;

  @Prop({ default: 0 })
  accuracy_percent: number;

  @Prop({ required: false })
  last_reviewed_at?: Date;

  @Prop({ required: false })
  learning_started_at?: Date;

  @Prop({ required: false })
  reviewing_started_at?: Date;

  @Prop({ required: false })
  mastered_at?: Date;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const UserVocabularyProgressSchema = SchemaFactory.createForClass(UserVocabularyProgress);
UserVocabularyProgressSchema.plugin(softDeletePlugin);
UserVocabularyProgressSchema.index({ user_id: 1, lexical_item_id: 1 }, { unique: true });
