/**
 * @file flashcard.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể flashcard
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type FlashcardDocument = Flashcard & Document;
export type FlashcardModel = SoftDeleteModel<FlashcardDocument>;

@Schema({
  collection: 'flashcards',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class Flashcard {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'FlashcardDeck', index: true })
  deck_id: string;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'LexicalItem', index: true })
  lexical_item_id: string;

  @Prop({ default: 0 })
  meaning_index: number;

  @Prop({ required: false })
  front_text?: string;

  @Prop({ required: false })
  back_text?: string;

  @Prop({ required: false })
  front_media_id?: string;

  @Prop({ required: false })
  back_media_id?: string;

  @Prop({ required: false })
  user_notes?: string;

  @Prop({ required: false })
  audio_media_id?: string;

  @Prop({ required: false })
  audio_url?: string;

  @Prop({ required: false })
  image_media_id?: string;

  @Prop({ default: false })
  audio_autoplay: boolean;

  @Prop({ default: 1 })
  order_index: number;

  @Prop({ required: false, default: 'MEDIUM' })
  difficulty_level?: string;

  @Prop({ default: 'ACTIVE' })
  status: string;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const FlashcardSchema = SchemaFactory.createForClass(Flashcard);
FlashcardSchema.plugin(softDeletePlugin);
FlashcardSchema.index({ deck_id: 1, lexical_item_id: 1 });
