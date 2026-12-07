/**
 * @file flashcard-deck.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể flashcard-deck
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type FlashcardDeckDocument = FlashcardDeck & Document;
export type FlashcardDeckModel = SoftDeleteModel<FlashcardDeckDocument>;

@Schema({
  collection: 'flashcard_decks',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class FlashcardDeck {
  @Prop({ required: true })
  name: string;

  @Prop({ required: false })
  name_vi?: string;

  @Prop({ required: false })
  description?: string;

  @Prop({ required: false })
  description_vi?: string;

  @Prop({ required: false, index: true })
  creator_id?: string;

  @Prop({ default: 'SYSTEM' })
  creator_type: string;

  @Prop({ required: false, type: MongooseSchema.Types.ObjectId, ref: 'FlashcardDeck', index: true })
  forked_from_deck_id?: string;

  @Prop({ required: false, type: MongooseSchema.Types.ObjectId, ref: 'Topic', index: true })
  topic_id?: string;

  @Prop({ required: false, default: 'A1', index: true })
  cefr_level?: string;

  @Prop({ type: [String], default: [] })
  tags: string[];

  @Prop({ type: [String], default: [] })
  tags_vi: string[];

  @Prop({ type: Object, default: {} })
  settings: Record<string, any>;

  @Prop({ default: 'PUBLIC', index: true })
  visibility: string;

  @Prop({ default: 0 })
  card_count: number;

  @Prop({ default: 0 })
  total_studied: number;

  @Prop({ default: 0 })
  total_users: number;

  @Prop({ default: 0 })
  avg_mastery_percent: number;

  @Prop({ default: 0 })
  save_count: number;

  @Prop({ default: false })
  is_featured: boolean;

  @Prop({ default: false })
  is_premium: boolean;

  @Prop({ default: 5.0 })
  rating_average: number;

  @Prop({ default: 0 })
  rating_count: number;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const FlashcardDeckSchema = SchemaFactory.createForClass(FlashcardDeck);
FlashcardDeckSchema.plugin(softDeletePlugin);
FlashcardDeckSchema.index({ visibility: 1, is_featured: 1 });
