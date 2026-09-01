/**
 * @file outbox-event.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể outbox-event
 */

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

  @Prop({ required: false })
  processed_at?: Date;
}

export const OutboxEventSchema = SchemaFactory.createForClass(OutboxEvent);

OutboxEventSchema.index({ status: 1, created_at: 1 });

OutboxEventSchema.index(
  { processed_at: 1 },
  {
    expireAfterSeconds: 7 * 24 * 60 * 60,
    partialFilterExpression: { processed_at: { $exists: true } },
  },
);
