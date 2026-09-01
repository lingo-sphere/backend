/**
 * @file review-session-item.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể review-session-item
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type ReviewSessionItemDocument = ReviewSessionItem & Document;
export type ReviewSessionItemModel = SoftDeleteModel<ReviewSessionItemDocument>;

@Schema({
  collection: 'review_session_items',
  timestamps: { createdAt: 'reviewed_at', updatedAt: false },
})
export class ReviewSessionItem {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'ReviewSession', index: true })
  review_session_id: string;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'LexicalItem', index: true })
  lexical_item_id: string;

  @Prop({ required: false, type: MongooseSchema.Types.ObjectId, ref: 'Flashcard' })
  card_id?: string;

  @Prop({ default: 1 })
  question_order: number;

  @Prop({ default: 'FLASHCARD' })
  review_mode: string;

  @Prop({ required: false })
  user_answer?: string;

  @Prop({ required: false })
  correct_answer?: string;

  @Prop({ default: true })
  is_correct: boolean;

  @Prop({ default: false })
  was_skipped: boolean;

  @Prop({ default: 0 })
  hints_used: number;

  @Prop({ default: 0 })
  time_spent_seconds: number;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const ReviewSessionItemSchema = SchemaFactory.createForClass(ReviewSessionItem);
ReviewSessionItemSchema.plugin(softDeletePlugin);
