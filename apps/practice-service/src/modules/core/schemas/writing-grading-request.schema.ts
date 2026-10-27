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
  @Prop() started_at?: Date;
  @Prop() processing_token?: string;
  @Prop() submission_id?: string;
  @Prop() error?: string;
}
export type WritingGradingRequestModel = Model<
  WritingGradingRequest & Document
>;
export const WritingGradingRequestSchema = SchemaFactory.createForClass(
  WritingGradingRequest,
);
WritingGradingRequestSchema.index(
  { user_id: 1, request_id: 1 },
  { unique: true },
);
