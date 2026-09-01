/**
 * @file ai-usage.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể ai-usage
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type AiUsageLogDocument = AiUsageLog & Document;
export type AiUsageSummaryDocument = AiUsageSummary & Document;

@Schema({
  collection: 'ai_usage_logs',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class AiUsageLog {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true })
  request_id: string;

  @Prop({ default: false, index: true })
  is_premium_at_time: boolean;

  @Prop({ required: false })
  plan_type_at_time: string;

  @Prop({ required: true, index: true })
  service_type: string;

  @Prop({ required: false })
  model_id: string;

  @Prop({ required: false })
  provider: string;

  @Prop({ required: false })
  request_prompt: string;

  @Prop({ default: 0 })
  request_tokens: number;

  @Prop({ required: false })
  response_text: string;

  @Prop({ default: 0 })
  response_tokens: number;

  @Prop({ default: 0 })
  cost_usd: number;

  @Prop({ default: 0 })
  cost_vnd: number;

  @Prop({ default: 0 })
  processing_time_ms: number;

  @Prop({ default: 0 })
  queue_time_ms: number;

  @Prop({ default: false })
  cache_hit: boolean;

  @Prop({ required: true, default: 'SUCCESS' })
  status: string;

  @Prop({ required: false })
  error_code: string;

  @Prop({ required: false })
  error_message: string;

  @Prop({ type: Object, default: {} })
  context_data: Record<string, any>;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}
export const AiUsageLogSchema = SchemaFactory.createForClass(AiUsageLog);
AiUsageLogSchema.plugin(softDeletePlugin);
AiUsageLogSchema.index({ user_id: 1, service_type: 1, created_at: -1 });

@Schema({
  collection: 'ai_usage_summary',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class AiUsageSummary {
  @Prop({ required: true, index: true })
  date: Date;

  @Prop({ required: true, default: 'DAILY', index: true })
  period_type: string;

  @Prop({ type: Object, default: {} })
  by_service: Record<string, any>;

  @Prop({ type: Object, default: {} })
  by_model: Record<string, any>;

  @Prop({ type: Object, default: {} })
  by_provider: Record<string, any>;

  @Prop({ default: 0 })
  total_users: number;

  @Prop({ default: 0 })
  active_users: number;

  @Prop({ default: 0 })
  new_users: number;

  @Prop({ default: 0 })
  premium_users: number;

  @Prop({ default: 0 })
  free_users: number;

  @Prop({ default: 0 })
  total_input_tokens: number;

  @Prop({ default: 0 })
  total_output_tokens: number;

  @Prop({ default: 0 })
  total_cost_usd: number;

  @Prop({ default: 0 })
  premium_cost_usd: number;

  @Prop({ default: 0 })
  free_cost_usd: number;

  @Prop({ default: 100 })
  success_rate: number;

  @Prop({ default: 0 })
  avg_latency_ms: number;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}
export const AiUsageSummarySchema = SchemaFactory.createForClass(AiUsageSummary);
AiUsageSummarySchema.plugin(softDeletePlugin);
AiUsageSummarySchema.index({ date: 1, period_type: 1 }, { unique: true });
