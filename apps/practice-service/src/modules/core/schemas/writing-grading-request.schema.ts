import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Model } from 'mongoose';

@Schema({ collection: 'writing_grading_requests', timestamps: true })
export class WritingGradingRequest {
  @Prop({ required: true }) user_id: string;
  @Prop({ required: true }) request_id: string;
  @Prop({ required: true }) exercise_id: string;
  @Prop({ type: Object, required: true }) input: Record<string, any>;
  @Prop({ type: Object, required: true }) context: Record<string, any>;
  @Prop({ default: 'PENDING' }) status: string;
  @Prop({ default: false }) notification_pending?: boolean;
  @Prop({ default: 0 }) review_revision?: number;
  @Prop({ type: Object }) support_review?: Record<string, any>;
  @Prop() started_at?: Date;
  @Prop() processing_token?: string;
  @Prop({ default: 0 }) auto_retry_count?: number;
  @Prop() next_retry_at?: Date;
  @Prop() submission_id?: string;
  @Prop() error?: string;
  @Prop() error_code?: string;
  @Prop() retryable?: boolean;
}
export type WritingGradingRequestModel = Model<
  WritingGradingRequest & Document
>;
export const WritingGradingRequestSchema = SchemaFactory.createForClass(
  WritingGradingRequest,
);
WritingGradingRequestSchema.index({ notification_pending: 1, status: 1 });
WritingGradingRequestSchema.index(
  { user_id: 1, request_id: 1 },
  { unique: true },
);

WritingGradingRequestSchema.index({ status: 1, 'input.async_grading': 1, started_at: 1, createdAt: 1 });

WritingGradingRequestSchema.index({ user_id: 1, createdAt: -1 });
