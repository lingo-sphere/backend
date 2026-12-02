// Schema Mongoose định nghĩa thực thể lưu trữ sự kiện Outbox phục vụ gửi tin cậy.

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type OutboxEventDocument = OutboxEvent & Document;

export enum OutboxStatus {
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  PROCESSED = 'PROCESSED',
  FAILED = 'FAILED',
}

@Schema({
  collection: 'outbox_events',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class OutboxEvent {
  @Prop({ required: false, index: true })
  event_id?: string;

  @Prop({ required: true, index: true })
  queue_name: string;

  @Prop({ required: true, index: true })
  event_type: string;

  @Prop({ type: Object, required: true })
  payload: Record<string, unknown>;

  @Prop({
    type: String,
    enum: OutboxStatus,
    default: OutboxStatus.PENDING,
    index: true,
  })
  status: OutboxStatus;

  @Prop({ default: 0 })
  retry_count: number;

  @Prop({ default: 5 })
  max_retries: number;

  @Prop({ required: false })
  error_message?: string;

  @Prop() processing_token?: string;
  @Prop() lease_expires_at?: Date;
  @Prop() next_attempt_at?: Date;

  @Prop({ required: false })
  processed_at?: Date;
}

export const OutboxEventSchema = SchemaFactory.createForClass(OutboxEvent);

OutboxEventSchema.index({ status: 1, created_at: 1 });
OutboxEventSchema.index({ status: 1, lease_expires_at: 1, next_attempt_at: 1, created_at: 1 });

OutboxEventSchema.index(
  { processed_at: 1 },
  {
    expireAfterSeconds: 7 * 24 * 60 * 60,
    partialFilterExpression: { processed_at: { $exists: true } },
  },
);
