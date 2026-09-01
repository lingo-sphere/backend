/**
 * @file flashcard-deck-enrollment.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể flashcard-deck-enrollment
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type FlashcardDeckEnrollmentDocument = FlashcardDeckEnrollment & Document;
export type FlashcardDeckEnrollmentModel = SoftDeleteModel<FlashcardDeckEnrollmentDocument>;

@Schema({
  collection: 'flashcard_deck_enrollments',
  timestamps: { createdAt: 'enrolled_at', updatedAt: 'updated_at' },
})
export class FlashcardDeckEnrollment {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'FlashcardDeck', index: true })
  deck_id: string;

  @Prop({ required: true, default: 'ACTIVE', index: true })
  status: string;

  @Prop({ default: 0 })
  total_cards: number;

  @Prop({ default: 0 })
  learning_count: number;

  @Prop({ default: 0 })
  reviewing_count: number;

  @Prop({ default: 0 })
  mastered_count: number;

  @Prop({ default: 0 })
  progress_percent: number;

  @Prop({ default: 0 })
  accuracy_percent: number;

  @Prop({ default: 0 })
  total_reviews: number;

  @Prop({ required: false })
  last_review_at?: Date;

  @Prop({ required: false })
  completed_at?: Date;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const FlashcardDeckEnrollmentSchema = SchemaFactory.createForClass(FlashcardDeckEnrollment);
FlashcardDeckEnrollmentSchema.plugin(softDeletePlugin);
FlashcardDeckEnrollmentSchema.index({ user_id: 1, deck_id: 1 }, { unique: true });
