import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type SubscriptionPlanDocument = SubscriptionPlan & Document;
export type SubscriptionPlanModel = SoftDeleteModel<SubscriptionPlanDocument>;

export enum PlanType {
  FREE = 'FREE',
  BASIC = 'BASIC',
  PREMIUM = 'PREMIUM',
  PREMIUM_PLUS = 'PREMIUM_PLUS',
  ENTERPRISE = 'ENTERPRISE',
}

@Schema({
  collection: 'subscription_plans',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class SubscriptionPlan {
  @Prop({ required: true })
  name_en: string;

  @Prop({ required: true })
  name_vi: string;

  @Prop({ required: true, unique: true, index: true })
  slug: string; // free, basic, premium, premium_plus

  @Prop({ required: true, enum: PlanType, default: PlanType.FREE, index: true })
  plan_type: string;

  @Prop({ default: 0, index: true })
  tier: number; // 0=free, 1=basic, 2=premium, 3=premium_plus

  // Pricing
  @Prop({ default: 0 })
  price_monthly: number;

  @Prop({ default: 0 })
  price_quarterly: number;

  @Prop({ default: 0 })
  price_semi_annual: number;

  @Prop({ default: 0 })
  price_yearly: number;

  @Prop({ default: 0 })
  price_lifetime: number;

  @Prop({ default: 'VND' })
  currency: string;

  // ========== AI EVALUATION QUOTAS ==========
  @Prop({ default: 0 })
  ai_evaluation_quota_monthly: number;

  @Prop({ default: 0 })
  ai_evaluation_quota_total: number;

  @Prop({ default: false })
  ai_evaluation_unlimited: boolean;

  // ========== AI TRANSLATION QUOTAS ==========
  @Prop({ default: 0 })
  ai_translation_quota_monthly: number;

  @Prop({ default: 0 })
  ai_translation_quota_total: number;

  @Prop({ default: false })
  ai_translation_unlimited: boolean;

  // ========== AI CHAT/TUTOR QUOTAS ==========
  @Prop({ default: 0 })
  ai_chat_quota_monthly: number;

  @Prop({ default: 20 })
  ai_chat_messages_per_session: number;

  @Prop({ default: false })
  ai_chat_unlimited: boolean;

  // ========== AI RAG QUOTAS ==========
  @Prop({ default: 0 })
  ai_rag_quota_monthly: number;

  @Prop({ default: false })
  ai_rag_unlimited: boolean;

  // ========== CONTENT ACCESS LIMITS ==========
  @Prop({ default: 3 })
  max_flashcard_decks: number;

  @Prop({ default: 50 })
  max_notes_limit: number;

  @Prop({ default: 100 })
  max_custom_vocabulary: number;

  // ========== PREMIUM FEATURES ==========
  @Prop({ default: false, index: true })
  is_premium: boolean;

  @Prop({ default: false })
  has_ai_learning_tracking: boolean;

  @Prop({ default: false })
  has_ai_evaluation: boolean;

  @Prop({ default: false })
  has_ai_translation: boolean;

  @Prop({ default: false })
  has_ai_chat: boolean;

  @Prop({ default: false })
  has_ai_tutor: boolean;

  @Prop({ default: false })
  has_ai_rag: boolean;

  @Prop({ default: false })
  has_full_toeic_access: boolean;

  @Prop({ default: false })
  has_full_topic_access: boolean;

  @Prop({ default: false })
  has_full_deck_access: boolean;

  @Prop({ default: false })
  has_full_grammar_access: boolean;

  @Prop({ default: false })
  has_priority_support: boolean;

  @Prop({ default: false })
  has_ad_free: boolean;

  @Prop({ default: false })
  has_offline_mode: boolean;

  @Prop({ default: false })
  has_export_data: boolean;

  // Subscription duration options
  @Prop({ default: true })
  allow_monthly: boolean;

  @Prop({ default: true })
  allow_quarterly: boolean;

  @Prop({ default: true })
  allow_semi_annual: boolean;

  @Prop({ default: true })
  allow_yearly: boolean;

  @Prop({ default: false })
  allow_lifetime: boolean;

  // Cost limits
  @Prop({ default: 0 })
  monthly_ai_cost_limit_usd: number;

  @Prop({ default: false })
  allow_ai_overage: boolean;

  @Prop({ default: 0 })
  ai_overage_rate_usd_per_token: number;

  @Prop({ default: true })
  is_active: boolean;

  @Prop({ default: false })
  is_featured: boolean;

  @Prop({ default: 0 })
  display_order: number;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const SubscriptionPlanSchema = SchemaFactory.createForClass(SubscriptionPlan);
SubscriptionPlanSchema.plugin(softDeletePlugin);
