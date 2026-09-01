/**
 * @file subscription-event.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể subscription-event
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type SubscriptionEventDocument = SubscriptionEvent & Document;
export type SubscriptionEventModel = SoftDeleteModel<SubscriptionEventDocument>;

@Schema({
  collection: 'subscription_events',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class SubscriptionEvent {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: false })
  subscription_id?: string;

  @Prop({ required: true, index: true })
  event_type: string;

  @Prop({ required: false })
  plan_id?: string;

  @Prop({ required: false })
  plan_slug?: string;

  @Prop({ required: false })
  plan_type?: string;

  @Prop({ required: false })
  previous_plan_id?: string;

  @Prop({ required: false })
  previous_plan_slug?: string;

  @Prop({ required: false })
  previous_plan_type?: string;

  @Prop({ required: true, default: false })
  is_premium: boolean;

  @Prop({ type: Object, default: {} })
  ai_quotas_snapshot: Record<string, any>;

  @Prop({ required: true, default: () => new Date() })
  effective_at: Date;

  @Prop({ required: false })
  expires_at?: Date;

  @Prop({ default: false, index: true })
  synced_to_ai_service: boolean;

  @Prop({ required: false })
  synced_to_ai_at?: Date;

  @Prop({ required: false })
  sync_error?: string;

  @Prop({ required: false, default: 'USER' })
  triggered_by?: string;

  @Prop({ type: Object, default: {} })
  metadata: Record<string, any>;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const SubscriptionEventSchema = SchemaFactory.createForClass(SubscriptionEvent);
SubscriptionEventSchema.plugin(softDeletePlugin);
SubscriptionEventSchema.index({ user_id: 1, created_at: -1 });
SubscriptionEventSchema.index({ synced_to_ai_service: 1, created_at: 1 });
