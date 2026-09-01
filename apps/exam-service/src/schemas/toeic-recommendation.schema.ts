/**
 * @file toeic-recommendation.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể toeic-recommendation
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type ToeicRecommendationDocument = ToeicRecommendation & Document;
export type ToeicRecommendationModel = SoftDeleteModel<ToeicRecommendationDocument>;

export enum ToeicRecommendationType {
  PART_PRACTICE = 'PART_PRACTICE',
  GRAMMAR_FOCUS = 'GRAMMAR_FOCUS',
  VOCABULARY_FOCUS = 'VOCABULARY_FOCUS',
  SKILL_PRACTICE = 'SKILL_PRACTICE',
}

@Schema({
  collection: 'toeic_recommendations',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class ToeicRecommendation {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: false, type: MongooseSchema.Types.ObjectId, ref: 'ExamAttempt', index: true })
  attempt_id: string;

  @Prop({ required: true, enum: ToeicRecommendationType, index: true })
  recommendation_type: string;

  @Prop({ default: 5, min: 1, max: 10, index: true })
  priority: number;

  @Prop({ required: true })
  title: string;

  @Prop({ required: false })
  title_vi: string;

  @Prop({ required: true })
  content: string;

  @Prop({ required: false })
  content_vi: string;

  @Prop({ required: false })
  target_part: number;

  @Prop({ required: false })
  target_skill: string;

  @Prop({ required: false })
  target_grammar_id: string;

  @Prop({ required: false })
  target_topic_id: string;

  @Prop({ default: 15 })
  estimated_minutes: number;

  @Prop({ required: false, default: 'PENDING', index: true })
  status: string;

  @Prop({ required: false })
  shown_at: Date;

  @Prop({ required: false })
  completed_at: Date;

  @Prop({ required: false })
  expires_at: Date;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const ToeicRecommendationSchema = SchemaFactory.createForClass(ToeicRecommendation);
ToeicRecommendationSchema.plugin(softDeletePlugin);
ToeicRecommendationSchema.index({ user_id: 1, status: 1 });
