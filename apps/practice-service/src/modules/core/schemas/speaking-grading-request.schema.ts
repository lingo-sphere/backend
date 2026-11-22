import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Model, Document } from 'mongoose';

/** Ungraded input is deliberately kept outside scored attempts and analytics. */
@Schema({ collection: 'speaking_grading_requests', timestamps: true })
export class SpeakingGradingRequest {
  @Prop({ required: true }) user_id: string;
  @Prop({ required: true }) request_id: string;
  @Prop({ required: true }) exercise_id: string;
  @Prop({ type: Object, required: true }) input: Record<string, any>;
  @Prop({ type: Object, required: true }) exercise_snapshot: Record<
    string,
    any
  >;
  @Prop({ default: 'PENDING' }) status: string;
  @Prop() started_at?: Date;
  @Prop() processing_token?: string;
  @Prop() content_hash?: string;
  @Prop() attempt_id?: string;
  @Prop() error?: string;
  @Prop() error_code?: string;
}
export type SpeakingGradingRequestModel = Model<
  SpeakingGradingRequest & Document
>;
export const SpeakingGradingRequestSchema = SchemaFactory.createForClass(
  SpeakingGradingRequest,
);
SpeakingGradingRequestSchema.index({ status: 1, 'input.async_grading': 1, started_at: 1, createdAt: 1 });
SpeakingGradingRequestSchema.index(
  { user_id: 1, request_id: 1 },
  { unique: true },
);
