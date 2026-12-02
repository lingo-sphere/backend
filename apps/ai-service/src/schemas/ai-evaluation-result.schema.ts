/**
 * @file ai-evaluation-result.schema.ts
 * @description DTO gửi bài thi Nói/Viết để AI chấm điểm và sửa lỗi
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type AiEvaluationResultDocument = AiEvaluationResult & Document;

export enum AiSourceService {
  PRACTICE = 'PRACTICE',
  EXAM = 'EXAM',
  VOCABULARY = 'VOCABULARY',
  COURSE = 'COURSE',
}

export enum AiSourceType {
  SPEAKING_ATTEMPT = 'SPEAKING_ATTEMPT',
  WRITING_SUBMISSION = 'WRITING_SUBMISSION',
  LISTENING_ATTEMPT = 'LISTENING_ATTEMPT',
  LISTENING_BLANK_ATTEMPT = 'LISTENING_BLANK_ATTEMPT',
  VOCABULARY_ATTEMPT = 'VOCABULARY_ATTEMPT',
  TOEIC_ATTEMPT = 'TOEIC_ATTEMPT',
  GRAMMAR_ATTEMPT = 'GRAMMAR_ATTEMPT',
}

export enum AiEvaluationType {
  SPEAKING = 'SPEAKING',
  PRONUNCIATION = 'PRONUNCIATION',
  WRITING = 'WRITING',
  LISTENING = 'LISTENING',
  VOCABULARY = 'VOCABULARY',
  GRAMMAR = 'GRAMMAR',
  TOEIC_ANALYSIS = 'TOEIC_ANALYSIS',
}

export enum AiEvaluationStatus {
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
}

@Schema({
  collection: 'ai_evaluation_results',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class AiEvaluationResult {
  @Prop({ type: Object }) provider_metrics?: Record<string, any>;
  @Prop() recovered_at?: Date;

  @Prop() recovery_reason?: string;

  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ default: false, index: true })
  is_premium_at_time: boolean;

  @Prop({ required: false, index: true })
  plan_type_at_time: string;

  @Prop({ required: false })
  subscription_plan_id_at_time: string;

  @Prop({ required: true, enum: AiSourceService, index: true })
  source_service: string;

  @Prop({ required: true, enum: AiSourceType, index: true })
  source_type: string;

  @Prop({ required: true, index: true })
  source_id: string;

  @Prop({ required: true, enum: AiEvaluationType, index: true })
  evaluation_type: string;

  @Prop({ type: Object, required: true })
  input_data: Record<string, any>;

  @Prop({ type: Object, required: true, default: {} })
  output_data: Record<string, any>;

  @Prop({ required: false })
  model_id: string;

  @Prop({ required: false })
  prompt_id: string;

  @Prop({ default: 0 })
  tokens_used: number;

  @Prop({ default: 0 })
  input_tokens: number;

  @Prop({ default: 0 })
  output_tokens: number;

  @Prop({ default: 0 })
  cost_usd: number;

  @Prop({ default: 0 })
  processing_time_ms: number;

  @Prop({ default: 0 })
  latency_ms: number;

  @Prop({ default: false })
  is_cached: boolean;

  @Prop({ required: false })
  learner_quota_log_id?: string;

  @Prop({ required: false })
  cache_key: string;

  @Prop({ required: false })
  cached_at: Date;

  @Prop({ required: true, enum: AiEvaluationStatus, default: AiEvaluationStatus.PENDING, index: true })
  status: string;

  @Prop({ required: false })
  error_message: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const AiEvaluationResultSchema = SchemaFactory.createForClass(AiEvaluationResult);
AiEvaluationResultSchema.plugin(softDeletePlugin);

AiEvaluationResultSchema.index({ user_id: 1, source_service: 1, source_type: 1 });
AiEvaluationResultSchema.index({ user_id: 1, source_service: 1, source_id: 1, evaluation_type: 1, created_at: -1 });
AiEvaluationResultSchema.index({ user_id: 1, created_at: -1 });
AiEvaluationResultSchema.index({ user_id: 1, is_premium_at_time: 1 });
AiEvaluationResultSchema.index({ status: 1, evaluation_type: 1 });
