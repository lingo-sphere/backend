// Định nghĩa schema lưu trữ nhật ký sử dụng và chi phí token AI.

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type AiUsageLogDocument = AiUsageLog & Document;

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
  context_data: Record<string, unknown>;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}
export const AiUsageLogSchema = SchemaFactory.createForClass(AiUsageLog);
AiUsageLogSchema.plugin(softDeletePlugin);
AiUsageLogSchema.index({ user_id: 1, service_type: 1, created_at: -1 });
AiUsageLogSchema.index({ user_id: 1, service_type: 1, status: 1, model_id: 1, created_at: 1 });
