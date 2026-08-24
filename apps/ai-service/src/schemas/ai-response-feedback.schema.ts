import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type AiResponseFeedbackDocument = AiResponseFeedback & Document;

export enum AiFeedbackType {
  HELPFUL = 'HELPFUL',
  NOT_HELPFUL = 'NOT_HELPFUL',
}

export enum AiFeedbackAdminStatus {
  PENDING = 'PENDING',
  REVIEWED = 'REVIEWED',
  RESOLVED = 'RESOLVED',
}

@Schema({
  collection: 'ai_response_feedback',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class AiResponseFeedback {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ default: false, index: true })
  is_premium_at_time: boolean;

  @Prop({ required: false })
  plan_type_at_time: string;

  // Generic source reference
  @Prop({ required: false, index: true })
  source_service: string; // AI, PRACTICE, EXAM, VOCABULARY

  @Prop({ required: false, index: true })
  source_type: string; // CHAT_MESSAGE, EVALUATION, TRANSLATION, EXPLANATION

  @Prop({ required: false, index: true })
  source_id: string; // ID của message/response/evaluation

  // Feedback content
  @Prop({ required: true, enum: AiFeedbackType, index: true })
  feedback_type: string;

  @Prop({ required: false, min: 1, max: 5 })
  rating?: number; // 1-5 stars

  @Prop({ required: false })
  comment: string;

  @Prop({ required: false })
  improvement_suggestion: string;

  // Admin review
  @Prop({ required: true, enum: AiFeedbackAdminStatus, default: AiFeedbackAdminStatus.PENDING, index: true })
  admin_status: string;

  @Prop({ required: false })
  admin_note: string;

  @Prop({ required: false })
  reviewed_by: string;

  @Prop({ required: false })
  reviewed_at: Date;

  // Quality tracking
  @Prop({ type: [String], default: [] })
  response_quality_tags: string[]; // ACCURATE, HELPFUL, INCOMPLETE, WRONG, OFF_TOPIC

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const AiResponseFeedbackSchema = SchemaFactory.createForClass(AiResponseFeedback);
AiResponseFeedbackSchema.plugin(softDeletePlugin);

AiResponseFeedbackSchema.index({ source_service: 1, source_type: 1, source_id: 1 });
AiResponseFeedbackSchema.index({ user_id: 1, created_at: -1 });
