/**
 * @file ai-response-feedback.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể ai-response-feedback
 */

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

  @Prop({ required: false, index: true })
  source_service: string;

  @Prop({ required: false, index: true })
  source_type: string;

  @Prop({ required: false, index: true })
  source_id: string;

  @Prop({ required: true, enum: AiFeedbackType, index: true })
  feedback_type: string;

  @Prop({ required: false, min: 1, max: 5 })
  rating?: number;

  @Prop({ required: false })
  comment: string;

  @Prop({ required: false })
  improvement_suggestion: string;

  @Prop({ required: true, enum: AiFeedbackAdminStatus, default: AiFeedbackAdminStatus.PENDING, index: true })
  admin_status: string;

  @Prop({ required: false })
  admin_note: string;

  @Prop({ required: false })
  reviewed_by: string;

  @Prop({ required: false })
  reviewed_at: Date;

  @Prop({ type: [String], default: [] })
  response_quality_tags: string[];

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const AiResponseFeedbackSchema = SchemaFactory.createForClass(AiResponseFeedback);
AiResponseFeedbackSchema.plugin(softDeletePlugin);

AiResponseFeedbackSchema.index({ source_service: 1, source_type: 1, source_id: 1 });
AiResponseFeedbackSchema.index({ user_id: 1, created_at: -1 });
