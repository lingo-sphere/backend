// Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể ai-user-quota.
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type AiUserQuotaDocument = AiUserQuota & Document;
export type AiPremiumAccessLogDocument = AiPremiumAccessLog & Document;
export type AiQuotaAlertDocument = AiQuotaAlert & Document;

@Schema({
  collection: 'ai_user_quotas',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class AiUserQuota {
  @Prop({ required: true, unique: true, index: true })
  user_id: string;

  @Prop() daily_quota_date?: string;
  @Prop({ default: 0 }) chat_used_daily: number;
  @Prop({ default: 0 }) translation_used_daily: number;
  @Prop({ default: 0 }) speaking_used_daily: number;
  @Prop({ default: 0 }) writing_used_daily: number;
  @Prop({ default: 0 }) reading_explanation_used_daily: number;
  @Prop() chat_quota_daily?: number;
  @Prop() translation_quota_daily?: number;
  @Prop() speaking_quota_daily?: number;
  @Prop() writing_quota_daily?: number;
  @Prop() listening_quota_daily?: number;
  @Prop() reading_quota_daily?: number;
  @Prop() grammar_quota_daily?: number;
  @Prop() ipa_quota_daily?: number;
  @Prop() diagnosis_quota_daily?: number;
  @Prop() owned_decks_limit?: number;
  @Prop() saved_decks_limit?: number;

  @Prop({ required: false })
  subscription_plan_id: string;

  @Prop({ required: false })
  subscription_plan_slug: string;

  @Prop({ required: false, default: 'Gói Miễn Phí' })
  plan_name: string;

  @Prop({ default: false, index: true })
  is_premium: boolean;

  @Prop({ required: false, default: 'FREE', index: true })
  plan_type: string;

  @Prop({ default: true })
  has_ai_evaluation: boolean;

  @Prop({ default: true })
  has_ai_translation: boolean;

  @Prop({ default: true })
  has_ai_chat: boolean;

  @Prop({ default: false })
  has_ai_tutor: boolean;

  @Prop({ default: false })
  has_ai_learning_tracking: boolean;

  @Prop({ default: false })
  has_full_access: boolean;

  @Prop({ default: 15 })
  evaluation_quota_monthly: number;

  @Prop({ default: 0 })
  evaluation_quota_total: number;

  @Prop({ default: 0 })
  evaluation_used_monthly: number;

  @Prop({ default: 0 })
  evaluation_used_total: number;

  @Prop({ default: false })
  evaluation_unlimited: boolean;

  @Prop({ default: 5 })
  translation_quota_monthly: number;

  @Prop({ default: 0 })
  translation_quota_total: number;

  @Prop({ default: 0 })
  translation_used_monthly: number;

  @Prop({ default: 0 })
  translation_used_total: number;

  @Prop({ default: false })
  translation_unlimited: boolean;

  @Prop({ default: 30 })
  chat_quota_monthly: number;

  @Prop({ default: 30 })
  chat_messages_limit: number;

  @Prop({ default: 0 })
  chat_used_monthly: number;

  @Prop({ default: 0 })
  chat_used_today: number;

  @Prop({ required: false })
  last_chat_date: Date;

  @Prop({ default: false })
  chat_unlimited: boolean;

  @Prop({ default: 1000 })
  context_token_limit: number;

  @Prop({ default: 5.0 })
  monthly_cost_limit_usd: number;

  @Prop({ default: 0 })
  monthly_cost_used: number;

  @Prop({ default: false })
  allow_overage: boolean;

  @Prop({ default: 0 })
  overage_rate_usd_per_token: number;

  @Prop({ default: 50 })
  rag_quota_monthly: number;

  @Prop({ default: 0 })
  rag_used_monthly: number;

  @Prop({ default: false })
  rag_unlimited: boolean;

  @Prop({ default: false, index: true })
  is_limited: boolean;

  @Prop({ required: false })
  limit_reason: string;

  @Prop({ default: false })
  is_suspended: boolean;

  @Prop({ required: false })
  last_reset_at: Date;

  @Prop({ required: false })
  next_reset_at: Date;

  @Prop({ default: 'MONTHLY' })
  reset_period: string;

  @Prop({ required: false })
  quota_period_start: Date;

  @Prop({ required: false })
  quota_period_end: Date;

  @Prop({ default: () => new Date() })
  last_synced_at: Date;

  @Prop({ default: 'USER_SERVICE' })
  sync_source: string;

  @Prop({ default: 'SYNCED' })
  sync_status: string;

  @Prop({ required: false })
  sync_error: string;

  @Prop({ required: false })
  subscription_expires_at: Date;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}
export const AiUserQuotaSchema = SchemaFactory.createForClass(AiUserQuota);
AiUserQuotaSchema.plugin(softDeletePlugin);
AiUserQuotaSchema.index({ user_id: 1, plan_type: 1 });

@Schema({
  collection: 'ai_premium_access_logs',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class AiPremiumAccessLog {
  @Prop() quota_bucket?: string;
  @Prop() audit_version?: number;
  @Prop() quota_deducted?: number;
  @Prop() quota_before?: number;
  @Prop() quota_limit?: number;
  @Prop() quota_unlimited?: boolean;
  @Prop() quota_period?: string;
  @Prop({ type: Object }) exercise_context?: Record<string, unknown>;
  @Prop({ type: Object }) execution?: Record<string, unknown>;
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, index: true })
  is_premium: boolean;

  @Prop({ required: true })
  plan_type: string;

  @Prop({ required: false })
  subscription_plan_id: string;

  @Prop({ required: true, index: true })
  feature_type: string;

  @Prop({ required: true })
  feature_name: string;

  @Prop({ required: true, default: true })
  access_granted: boolean;

  @Prop({ required: false })
  denial_reason: string;

  @Prop({ default: 0 })
  quota_remaining: number;

  @Prop({ default: 0 })
  quota_used: number;

  @Prop({ required: false })
  source_service: string;

  @Prop({ required: false })
  source_id: string;

  @Prop({ default: 0 })
  estimated_cost_usd: number;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}
export const AiPremiumAccessLogSchema = SchemaFactory.createForClass(AiPremiumAccessLog);
AiPremiumAccessLogSchema.plugin(softDeletePlugin);
AiPremiumAccessLogSchema.index({ user_id: 1, created_at: -1 });
AiPremiumAccessLogSchema.index({ created_at: -1, _id: -1 });

@Schema({
  collection: 'ai_quota_alerts',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class AiQuotaAlert {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true })
  plan_type: string;

  @Prop({ required: true, index: true })
  feature_type: string;

  @Prop({ required: true, index: true })
  alert_type: string;

  @Prop({ required: true })
  threshold_percent: number;

  @Prop({ default: 0 })
  quota_limit: number;

  @Prop({ default: 0 })
  quota_used: number;

  @Prop({ default: 0 })
  quota_remaining: number;

  @Prop({ default: false, index: true })
  notification_sent: boolean;

  @Prop({ required: false })
  notification_sent_at: Date;

  @Prop({ default: 'IN_APP' })
  notification_channel: string;

  @Prop({ required: false })
  user_action: string;

  @Prop({ required: false })
  user_action_at: Date;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}
export const AiQuotaAlertSchema = SchemaFactory.createForClass(AiQuotaAlert);
AiQuotaAlertSchema.plugin(softDeletePlugin);
AiQuotaAlertSchema.index({ user_id: 1, feature_type: 1, created_at: -1 });
