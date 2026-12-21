import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Model } from 'mongoose';

@Schema({ collection: 'ai_writing_requests', timestamps: true })
export class AiWritingRequest {
  @Prop({ required: true }) user_id: string;
  @Prop({ required: true }) source_service: string;
  @Prop({ required: true }) source_type: string;
  @Prop({ required: true }) source_id: string;
  @Prop({ required: true }) input_hash: string;
  @Prop({ required: true }) status: string;
  @Prop() owner_token?: string;
  @Prop() lease_expires_at?: Date;
  @Prop({ default: 1 }) attempts: number;
  @Prop({ default: 0 }) provider_attempts: number;
  @Prop({ default: 0 }) consecutive_failed_attempts?: number;
  @Prop() last_failed_at?: Date;
  @Prop() evaluation_id?: string;
  @Prop() quota_state?: string;
  @Prop({ type: Object }) quota_receipt?: Record<string, any>;
}
export type AiWritingRequestModel = Model<AiWritingRequest & Document>;
export const AiWritingRequestSchema =
  SchemaFactory.createForClass(AiWritingRequest);
AiWritingRequestSchema.index(
  { user_id: 1, source_service: 1, source_type: 1, source_id: 1 },
  { unique: true },
);
