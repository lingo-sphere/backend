import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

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
  payload: Record<string, any>;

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

// 1. Compound index cho Worker quét các sự kiện PENDING với tốc độ cao
OutboxEventSchema.index({ status: 1, created_at: 1 });

// 2. TTL Index: MongoDB tự động xóa vĩnh viễn các sự kiện đã PROCESSED sau 7 ngày (604,800 giây)
OutboxEventSchema.index(
  { processed_at: 1 },
  {
    expireAfterSeconds: 7 * 24 * 60 * 60,
    partialFilterExpression: { processed_at: { $exists: true } },
  },
);
