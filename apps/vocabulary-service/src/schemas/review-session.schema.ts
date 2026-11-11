/**
 * @file review-session.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể review-session
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type ReviewSessionDocument = ReviewSession & Document;
export type ReviewSessionModel = SoftDeleteModel<ReviewSessionDocument>;

export enum VocabSessionType {
  LEARN_NEW = 'LEARN_NEW',
  REVIEW = 'REVIEW',
}

@Schema({ _id: false })
export class SessionQueueItem {
  @Prop({ required: true, type: String, ref: 'Vocabulary' })
  lexical_item_id: string;

  @Prop({ default: 'NEW' })
  stage: string;

  @Prop({ default: 0 })
  consecutive_correct: number;

  @Prop({ default: false })
  is_resolved: boolean;

  @Prop({ default: 0 })
  incorrect_attempts: number;

  @Prop({ required: false })
  last_asked_at?: Date;
}

@Schema({
  collection: 'review_sessions',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class ReviewSession {
  @Prop({ type: Object }) learning_state?: Record<string, any>;
  @Prop() session_key?: string;
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: false, type: MongooseSchema.Types.ObjectId, ref: 'FlashcardDeck', index: true })
  deck_id?: string;

  @Prop({ required: false, type: MongooseSchema.Types.ObjectId, ref: 'Topic', index: true })
  topic_id?: string;

  // === Tách rõ ràng loại phiên: Học từ mới vs Ôn tập ===
  @Prop({ required: true, enum: VocabSessionType, default: VocabSessionType.REVIEW, index: true })
  session_type: string;

  @Prop({ required: true, default: 'SMART_ADAPTIVE' })
  session_mode: string;

  @Prop({ required: true, default: 'ALL' })
  review_type: string;

  @Prop({ type: [String], default: [] })
  source_lexical_items: string[];

  @Prop({ type: [SessionQueueItem], default: [] })
  queue_items: SessionQueueItem[];

  @Prop({ required: true, default: () => new Date() })
  started_at: Date;

  @Prop({ required: false })
  ended_at?: Date;

  @Prop({ required: false, default: 0 })
  duration_seconds: number;

  // === Tách biệt thời gian học mới và thời gian ôn tập ===
  @Prop({ default: 0 })
  learning_time_seconds: number;

  @Prop({ default: 0 })
  review_time_seconds: number;

  @Prop({ default: 0 })
  total_cards: number;

  @Prop({ default: 0 })
  cards_reviewed: number;

  @Prop({ default: 0 })
  correct_count: number;

  @Prop({ default: 0 })
  incorrect_count: number;

  @Prop({ default: 0 })
  near_correct_count: number;

  @Prop({ default: 0 })
  skipped_count: number;

  @Prop({ default: 0 })
  accuracy_percent: number;

  @Prop({ default: 0 })
  hints_used_total: number;

  @Prop({ default: 0 })
  xp_earned: number;

  @Prop({ required: false })
  device_type?: string;

  @Prop({ required: true, default: 'IN_PROGRESS', index: true })
  status: string;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const ReviewSessionSchema = SchemaFactory.createForClass(ReviewSession);
ReviewSessionSchema.plugin(softDeletePlugin);
ReviewSessionSchema.index({ user_id: 1, created_at: -1 });
ReviewSessionSchema.index({ user_id: 1, session_type: 1 });
