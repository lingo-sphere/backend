/**
 * @file subscription-history.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể subscription-history
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type SubscriptionHistoryDocument = SubscriptionHistory & Document;
export type SubscriptionHistoryModel = SoftDeleteModel<SubscriptionHistoryDocument>;

export enum SubscriptionActionType {
  START = 'START',
  UPGRADE = 'UPGRADE',
  DOWNGRADE = 'DOWNGRADE',
  CANCEL = 'CANCEL',
  RENEW = 'RENEW',
  EXPIRE = 'EXPIRE',
}

@Schema({
  collection: 'subscription_history',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class SubscriptionHistory {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: false, type: MongooseSchema.Types.ObjectId, ref: 'UserSubscription' })
  subscription_id?: string;

  @Prop({ required: true, enum: SubscriptionActionType, index: true })
  action_type: string;

  @Prop({ required: false })
  from_plan_id?: string;

  @Prop({ required: false })
  to_plan_id?: string;

  @Prop({ required: false })
  from_plan_type?: string;

  @Prop({ required: false })
  to_plan_type?: string;

  @Prop({ default: 0 })
  price_paid: number;

  @Prop({ required: false })
  billing_cycle?: string;

  @Prop({ type: Object, default: {} })
  quota_before: Record<string, any>;

  @Prop({ type: Object, default: {} })
  quota_after: Record<string, any>;

  @Prop({ default: 0 })
  evaluation_quota_before: number;

  @Prop({ default: 0 })
  evaluation_quota_after: number;

  @Prop({ default: 0 })
  translation_quota_before: number;

  @Prop({ default: 0 })
  translation_quota_after: number;

  @Prop({ default: 0 })
  chat_quota_before: number;

  @Prop({ default: 0 })
  chat_quota_after: number;

  @Prop({ required: false })
  reason?: string;

  @Prop({ required: false })
  payment_id?: string;

  @Prop({ required: false })
  payment_status?: string;

  @Prop({ type: Object, default: {} })
  metadata: Record<string, any>;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const SubscriptionHistorySchema = SchemaFactory.createForClass(SubscriptionHistory);
SubscriptionHistorySchema.plugin(softDeletePlugin);
SubscriptionHistorySchema.index({ user_id: 1, created_at: -1 });
