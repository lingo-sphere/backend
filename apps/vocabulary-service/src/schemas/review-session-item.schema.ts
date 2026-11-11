/**
 * @file review-session-item.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể review-session-item (Learning Evidence)
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type ReviewSessionItemDocument = ReviewSessionItem & Document;
export type ReviewSessionItemModel = SoftDeleteModel<ReviewSessionItemDocument>;

export enum LearningAnswerResult {
  CORRECT = 'CORRECT',
  NEAR_CORRECT = 'NEAR_CORRECT',
  INCORRECT = 'INCORRECT',
}

export enum LearningMistakeType {
  NONE = 'NONE',
  SPELLING = 'SPELLING',
  MEANING = 'MEANING',
  HEARING = 'HEARING',
  GRAMMAR = 'GRAMMAR',
}

@Schema({
  collection: 'review_session_items',
  timestamps: { createdAt: 'reviewed_at', updatedAt: false },
})
export class ReviewSessionItem {
  @Prop() question_id?: string;
  @Prop() queue_item_id?: string;
  @Prop({ default: 0 }) meaning_index?: number;
  @Prop({ type: Object }) feedback?: Record<string, any>;
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'ReviewSession', index: true })
  review_session_id: string;

  @Prop({ required: true, type: String, ref: 'Vocabulary', index: true })
  lexical_item_id: string;

  @Prop({ required: false, type: MongooseSchema.Types.ObjectId, ref: 'Flashcard' })
  card_id?: string;

  @Prop({ default: 1 })
  question_order: number;

  @Prop({ default: 'FLASHCARD', index: true })
  review_mode: string;

  @Prop({ required: false })
  user_answer?: string;

  @Prop({ required: false })
  correct_answer?: string;

  // === Learning Evidence Evaluation ===
  @Prop({ default: true })
  is_correct: boolean;

  @Prop({ required: true, enum: LearningAnswerResult, default: LearningAnswerResult.CORRECT, index: true })
  result: string;

  @Prop({ required: true, enum: LearningMistakeType, default: LearningMistakeType.NONE, index: true })
  mistake_type: string;

  @Prop({ default: 0 })
  edit_distance: number;

  @Prop({ default: 1.0 })
  evidence_weight: number;

  @Prop({ default: 'EN_TO_VI' })
  direction: string;

  @Prop({ default: 3 })
  srs_grade: number; // 1 (Again), 2 (Hard), 3 (Good), 4 (Easy)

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
ReviewSessionItemSchema.index({ review_session_id: 1, question_order: 1 });
ReviewSessionItemSchema.index({ lexical_item_id: 1, review_mode: 1 });
