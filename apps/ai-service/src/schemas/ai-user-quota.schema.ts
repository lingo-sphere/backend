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

  // Subscription snapshot (sync từ User Service)
  @Prop({ required: false })
  subscription_plan_id: string;

  @Prop({ required: false })
  subscription_plan_slug: string;

  @Prop({ required: false, default: 'Gói Miễn Phí' })
  plan_name: string;

  @Prop({ default: false, index: true })
  is_premium: boolean;

  @Prop({ required: false, default: 'FREE', index: true })
  plan_type: string; // FREE, BASIC, PREMIUM, PREMIUM_PLUS, ENTERPRISE

  // Feature flags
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

  // ========== EVALUATION QUOTAS ==========
  @Prop({ default: 10 })
  evaluation_quota_monthly: number;

  @Prop({ default: 0 })
  evaluation_quota_total: number;

  @Prop({ default: 0 })
  evaluation_used_monthly: number;

  @Prop({ default: 0 })
  evaluation_used_total: number;

  @Prop({ default: false })
  evaluation_unlimited: boolean;

  // ========== TRANSLATION QUOTAS ==========
  @Prop({ default: 50 })
  translation_quota_monthly: number;

  @Prop({ default: 0 })
  translation_quota_total: number;

  @Prop({ default: 0 })
  translation_used_monthly: number;

  @Prop({ default: 0 })
  translation_used_total: number;

  @Prop({ default: false })
  translation_unlimited: boolean;

  // ========== CHAT/TUTOR QUOTAS ==========
  @Prop({ default: 20 })
  chat_quota_monthly: number;

  @Prop({ default: 30 })
  chat_messages_limit: number;

  @Prop({ default: 0 })
  chat_used_monthly: number;

  @Prop({ default: false })
  chat_unlimited: boolean;

  // ========== COST TRACKING ==========
  @Prop({ default: 5.0 })
  monthly_cost_limit_usd: number;

  @Prop({ default: 0 })
  monthly_cost_used: number;

  @Prop({ default: false })
  allow_overage: boolean;

  @Prop({ default: 0 })
  overage_rate_usd_per_token: number;

  // ========== RAG QUOTAS ==========
  @Prop({ default: 50 })
  rag_quota_monthly: number;

  @Prop({ default: 0 })
  rag_used_monthly: number;

  @Prop({ default: false })
  rag_unlimited: boolean;

  // ========== STATUS & LIMITS ==========
  @Prop({ default: false, index: true })
  is_limited: boolean;

  @Prop({ required: false })
  limit_reason: string; // QUOTA_EXCEEDED, PLAN_EXPIRED, BILLING_FAILED, NOT_PREMIUM

  @Prop({ default: false })
  is_suspended: boolean;

  // ========== RESET TRACKING ==========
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

  // ========== SYNC METADATA ==========
  @Prop({ default: () => new Date() })
  last_synced_at: Date;

  @Prop({ default: 'USER_SERVICE' })
  sync_source: string;

  @Prop({ default: 'SYNCED' })
  sync_status: string; // SYNCED, PENDING, FAILED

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
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, index: true })
  is_premium: boolean;

  @Prop({ required: true })
  plan_type: string;

  @Prop({ required: false })
  subscription_plan_id: string;

  @Prop({ required: true, index: true })
  feature_type: string; // EVALUATION, TRANSLATION, CHAT, TUTOR, RAG

  @Prop({ required: true })
  feature_name: string;

  @Prop({ required: true, default: true })
  access_granted: boolean;

  @Prop({ required: false })
  denial_reason: string; // NOT_PREMIUM, QUOTA_EXCEEDED, FEATURE_DISABLED

  @Prop({ default: 0 })
  quota_remaining: number;

  @Prop({ default: 0 })
  quota_used: number;

  @Prop({ required: false })
  source_service: string; // PRACTICE, EXAM, VOCABULARY, COURSE, DIRECT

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
  feature_type: string; // EVALUATION, TRANSLATION, CHAT

  @Prop({ required: true, index: true })
  alert_type: string; // QUOTA_WARNING, QUOTA_CRITICAL, QUOTA_EXCEEDED

  @Prop({ required: true })
  threshold_percent: number; // 80, 90, 100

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
  notification_channel: string; // EMAIL, PUSH, IN_APP

  @Prop({ required: false })
  user_action: string; // UPGRADED, IGNORED, PURCHASED_ADDON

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
