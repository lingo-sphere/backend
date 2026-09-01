/**
 * @file user-subscription.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể user-subscription
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type UserSubscriptionDocument = UserSubscription & Document;
export type UserSubscriptionModel = SoftDeleteModel<UserSubscriptionDocument>;

export enum SubscriptionStatus {
  ACTIVE = 'ACTIVE',
  CANCELLED = 'CANCELLED',
  EXPIRED = 'EXPIRED',
  PAUSED = 'PAUSED',
  PENDING = 'PENDING',
}

export enum BillingCycle {
  MONTHLY = 'MONTHLY',
  QUARTERLY = 'QUARTERLY',
  SEMI_ANNUAL = 'SEMI_ANNUAL',
  YEARLY = 'YEARLY',
  LIFETIME = 'LIFETIME',
}

@Schema({
  collection: 'user_subscriptions',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class UserSubscription {
  @Prop({ required: true, unique: true, index: true })
  user_id: string;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'SubscriptionPlan', index: true })
  plan_id: string;

  @Prop({ required: true, enum: BillingCycle, default: BillingCycle.MONTHLY })
  billing_cycle: string;

  @Prop({ required: true, default: 0 })
  price_paid: number;

  @Prop({ required: true, enum: SubscriptionStatus, default: SubscriptionStatus.ACTIVE, index: true })
  status: string;

  @Prop({ required: true, default: () => new Date() })
  started_at: Date;

  @Prop({ required: false, index: true })
  expires_at?: Date;

  @Prop({ required: false })
  cancelled_at?: Date;

  @Prop({ default: true })
  auto_renew: boolean;

  @Prop({ required: false })
  payment_method?: string;

  @Prop({ required: false })
  payment_id?: string;

  @Prop({ default: 0 })
  ai_evaluations_used_this_period: number;

  @Prop({ default: 0 })
  ai_evaluations_used_total: number;

  @Prop({ default: 0 })
  ai_translations_used_this_period: number;

  @Prop({ default: 0 })
  ai_translations_used_total: number;

  @Prop({ default: 0 })
  ai_chat_messages_used_this_period: number;

  @Prop({ default: 0 })
  ai_evaluation_quota_period: number;

  @Prop({ default: 0 })
  ai_evaluation_quota_total: number;

  @Prop({ default: 0 })
  ai_translation_quota_period: number;

  @Prop({ default: 0 })
  ai_translation_quota_total: number;

  @Prop({ default: 0 })
  ai_chat_quota_period: number;

  @Prop({ default: false })
  ai_chat_unlimited: boolean;

  @Prop({ default: false })
  ai_evaluation_unlimited: boolean;

  @Prop({ default: false })
  ai_translation_unlimited: boolean;

  @Prop({ type: Object, default: {} })
  quota_snapshot: Record<string, any>;

  @Prop({ required: false })
  next_billing_at?: Date;

  @Prop({ default: 0 })
  next_billing_amount: number;

  @Prop({ type: Object, default: {} })
  metadata: Record<string, any>;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const UserSubscriptionSchema = SchemaFactory.createForClass(UserSubscription);
UserSubscriptionSchema.plugin(softDeletePlugin);
