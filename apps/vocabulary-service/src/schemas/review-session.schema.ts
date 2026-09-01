/**
 * @file review-session.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể review-session
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type ReviewSessionDocument = ReviewSession & Document;
export type ReviewSessionModel = SoftDeleteModel<ReviewSessionDocument>;

@Schema({
  collection: 'review_sessions',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class ReviewSession {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: false, type: MongooseSchema.Types.ObjectId, ref: 'FlashcardDeck', index: true })
  deck_id?: string;

  @Prop({ required: true, default: 'FLASHCARD' })
  session_mode: string;

  @Prop({ required: true, default: 'ALL' })
  review_type: string;

  @Prop({ type: [String], default: [] })
  source_lexical_items: string[];

  @Prop({ required: true, default: () => new Date() })
  started_at: Date;

  @Prop({ required: false })
  ended_at?: Date;

  @Prop({ required: false, default: 0 })
  duration_seconds: number;

  @Prop({ default: 0 })
  total_cards: number;

  @Prop({ default: 0 })
  cards_reviewed: number;

  @Prop({ default: 0 })
  correct_count: number;

  @Prop({ default: 0 })
  incorrect_count: number;

  @Prop({ default: 0 })
  skipped_count: number;

  @Prop({ default: 0 })
  accuracy_percent: number;

  @Prop({ default: 0 })
  hints_used_total: number;

  @Prop({ required: false })
  device_type?: string;

  @Prop({ required: true, default: 'COMPLETED', index: true })
  status: string;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const ReviewSessionSchema = SchemaFactory.createForClass(ReviewSession);
ReviewSessionSchema.plugin(softDeletePlugin);
ReviewSessionSchema.index({ user_id: 1, created_at: -1 });
