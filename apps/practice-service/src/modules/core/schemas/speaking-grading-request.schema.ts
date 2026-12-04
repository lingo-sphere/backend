import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Model, Document } from 'mongoose';

/** Ungraded input is deliberately kept outside scored attempts and analytics. */
@Schema({ collection: 'speaking_grading_requests', timestamps: true })
export class SpeakingGradingRequest {
  @Prop({ type: [Object], default: undefined }) recordings?: Record<string, any>[];
  @Prop() audio_archived_at?: Date;
  @Prop() audio_deleted_at?: Date;
  @Prop({ required: true }) user_id: string;
  @Prop({ required: true }) request_id: string;
  @Prop({ required: true }) exercise_id: string;
  @Prop({ type: Object, required: true }) input: Record<string, any>;
  @Prop({ type: Object, required: true }) exercise_snapshot: Record<
    string,
    any
  >;
  @Prop({ default: 'PENDING' }) status: string;
  @Prop({ default: false }) notification_pending?: boolean;
  @Prop({ default: 0 }) review_revision?: number;
  @Prop({ type: Object }) support_review?: Record<string, any>;
  @Prop() started_at?: Date;
  @Prop() processing_token?: string;
  @Prop() content_hash?: string;
  @Prop() attempt_id?: string;
  @Prop() error?: string;
  @Prop() error_code?: string;
  @Prop({ default: 0 }) grading_attempts?: number;
  @Prop() next_grading_at?: Date;
  @Prop() failure_category?: string;
  @Prop() retryable?: boolean;
  @Prop({ type: [Number], default: undefined }) completed_turns?: number[];
  @Prop({ type: [Number], default: undefined }) pending_turns?: number[];
}
export type SpeakingGradingRequestModel = Model<
  SpeakingGradingRequest & Document
>;
export const SpeakingGradingRequestSchema = SchemaFactory.createForClass(
  SpeakingGradingRequest,
);
SpeakingGradingRequestSchema.index({ notification_pending: 1, status: 1 });
SpeakingGradingRequestSchema.index({ status: 1, 'input.async_grading': 1, started_at: 1, createdAt: 1 });
SpeakingGradingRequestSchema.index(
  { user_id: 1, request_id: 1 },
  { unique: true },
);

SpeakingGradingRequestSchema.index({ user_id: 1, createdAt: -1 });
