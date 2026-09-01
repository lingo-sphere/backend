/**
 * @file flashcard-deck-category.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể flashcard-deck-category
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type FlashcardDeckCategoryDocument = FlashcardDeckCategory & Document;
export type FlashcardDeckCategoryModel = SoftDeleteModel<FlashcardDeckCategoryDocument>;

@Schema({
  collection: 'flashcard_deck_categories',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class FlashcardDeckCategory {
  @Prop({ required: true })
  category_name: string;

  @Prop({ required: false })
  category_name_vi?: string;

  @Prop({ required: false, unique: true, sparse: true, index: true })
  slug?: string;

  @Prop({ required: false, type: MongooseSchema.Types.ObjectId, ref: 'FlashcardDeckCategory' })
  parent_category_id?: string;

  @Prop({ required: false })
  icon_url?: string;

  @Prop({ required: false })
  cover_image_url?: string;

  @Prop({ default: 0 })
  display_order: number;

  @Prop({ default: false })
  is_featured: boolean;

  @Prop({ default: false })
  is_premium: boolean;

  @Prop({ default: 0 })
  total_decks: number;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const FlashcardDeckCategorySchema = SchemaFactory.createForClass(FlashcardDeckCategory);
FlashcardDeckCategorySchema.plugin(softDeletePlugin);
