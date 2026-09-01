/**
 * @file email-subscription.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể email-subscription
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type EmailSubscriptionDocument = EmailSubscription & Document;
export type EmailSubscriptionModel = SoftDeleteModel<EmailSubscriptionDocument>;

@Schema({
  collection: 'email_subscriptions',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class EmailSubscription {
  @Prop({ required: true, unique: true, index: true })
  email: string;

  @Prop({ required: true, default: 'ACTIVE', index: true })
  status: string;

  @Prop({ type: [String], default: ['MARKETING', 'SYSTEM'] })
  categories: string[];

  @Prop({ default: () => new Date() })
  consent_given_at: Date;

  @Prop({ required: false })
  unsubscribed_at?: Date;

  @Prop({ required: false })
  unsubscribe_reason?: string;

  @Prop({ default: 0 })
  total_sent: number;

  @Prop({ default: 0 })
  total_opened: number;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const EmailSubscriptionSchema = SchemaFactory.createForClass(EmailSubscription);
EmailSubscriptionSchema.plugin(softDeletePlugin);
