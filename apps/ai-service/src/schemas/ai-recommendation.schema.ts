import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type AiRecommendationDocument = AiRecommendation & Document;

export enum AiRecommendationType {
  VOCABULARY = 'VOCABULARY',
  GRAMMAR = 'GRAMMAR',
  PRACTICE = 'PRACTICE',
  COURSE = 'COURSE',
  TOEIC = 'TOEIC',
  GENERAL = 'GENERAL',
  SPEAKING = 'SPEAKING',
  WRITING = 'WRITING',
  LISTENING = 'LISTENING',
}

export enum AiRecommendationStatus {
  PENDING = 'PENDING',
  SHOWN = 'SHOWN',
  COMPLETED = 'COMPLETED',
  DISMISSED = 'DISMISSED',
  EXPIRED = 'EXPIRED',
}

@Schema({
  collection: 'ai_recommendations',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class AiRecommendation {
  @Prop({ required: true, index: true })
  user_id: string;

  // Premium tracking
  @Prop({ default: false, index: true })
  is_premium_at_time: boolean;

  @Prop({ required: false })
  plan_type_at_time: string;

  @Prop({ required: true, enum: AiRecommendationType, index: true })
  recommendation_type: string;

  // Content
  @Prop({ required: true })
  title: string;

  @Prop({ required: false })
  title_vi: string;

  @Prop({ required: true })
  content: string;

  @Prop({ required: false })
  content_vi: string;

  // Target reference - Generic
  @Prop({ required: false, index: true })
  target_content_type: string; // lexical_item, grammar_point, practice_set, course, exercise, topic, toeic_part

  @Prop({ required: false, index: true })
  target_content_id: string;

  // Reason
  @Prop({ required: false })
  reason_code: string; // WEAK_AREA, STRENGTH, PROGRESS, BASED_ON, TOEIC_RESULT, PRACTICE_MISSED, STREAK

  @Prop({ required: false })
  reason_detail: string;

  // Priority & effort
  @Prop({ default: 5, min: 1, max: 10, index: true })
  priority: number; // 1-10

  @Prop({ default: 15 })
  estimated_minutes: number;

  // AI metadata
  @Prop({ default: 0.9 })
  ai_confidence: number;

  @Prop({ type: Object, default: {} })
  source_data: Record<string, any>; // snapshot context

  // Status
  @Prop({ required: true, enum: AiRecommendationStatus, default: AiRecommendationStatus.PENDING, index: true })
  status: string;

  @Prop({ required: false })
  shown_at: Date;

  @Prop({ required: false })
  completed_at: Date;

  @Prop({ required: false })
  user_feedback: string; // ACCEPTED, DISMISSED, COMPLETED

  @Prop({ required: false })
  expires_at: Date;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const AiRecommendationSchema = SchemaFactory.createForClass(AiRecommendation);
AiRecommendationSchema.plugin(softDeletePlugin);

AiRecommendationSchema.index({ user_id: 1, status: 1 });
AiRecommendationSchema.index({ user_id: 1, recommendation_type: 1 });
AiRecommendationSchema.index({ user_id: 1, priority: -1 });
