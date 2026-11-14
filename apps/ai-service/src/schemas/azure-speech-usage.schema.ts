import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export const AZURE_USAGE_STATUSES = ['STARTED', 'SENT', 'SUCCESS', 'FAILED', 'TIMED_OUT', 'CANCELLED', 'CACHE_HIT'] as const;
export type AzureUsageStatus = typeof AZURE_USAGE_STATUSES[number];
export type AzureSpeechUsageDocument = HydratedDocument<AzureSpeechUsage>;

@Schema({ collection: 'azure_speech_usage_logs', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } })
export class AzureSpeechUsage {
  @Prop({ type: String }) _id: string;
  @Prop({ required: true, index: true }) user_id: string;
  @Prop({ required: true, index: true }) request_id: string;
  @Prop({ index: true }) attempt_id?: string;
  @Prop({ index: true }) learner_quota_log_id?: string;
  @Prop({ required: true, index: true }) exercise_id: string;
  @Prop() exercise_title?: string;
  @Prop({ required: true }) exercise_type: string;
  @Prop({ required: true }) turn_number: number;
  @Prop({ required: true }) call_index: number;
  @Prop({ required: true }) audio_sha256: string;
  @Prop({ required: true }) region: string;
  @Prop({ required: true }) locale: string;
  @Prop({ enum: ['SCRIPTED', 'UNSCRIPTED'], required: true }) mode: string;
  @Prop({ default: false }) prosody_enabled: boolean;
  @Prop() assessment_version?: string;
  @Prop({ default: false }) provider_dispatched: boolean;
  @Prop({ type: Number, default: null }) audio_duration_seconds: number | null;
  @Prop({ type: Number, default: null }) audio_seconds_submitted: number | null;
  @Prop({ type: Number, default: null }) estimated_rate_usd_per_hour: number | null;
  @Prop({ type: Number, default: null }) cost_usd_estimate: number | null;
  @Prop({ default: true }) cost_is_estimate: boolean;
  @Prop({ type: String, enum: AZURE_USAGE_STATUSES, default: 'STARTED', index: true }) status: AzureUsageStatus;
  @Prop() provider_result_id?: string;
  @Prop() error_code?: string;
  @Prop() dispatched_at?: Date;
  @Prop() completed_at?: Date;
  @Prop({ type: Number, default: null }) processing_time_ms: number | null;
  @Prop({ type: Date }) created_at: Date;
}
export const AzureSpeechUsageSchema = SchemaFactory.createForClass(AzureSpeechUsage);
AzureSpeechUsageSchema.index({ user_id: 1, request_id: 1, turn_number: 1, call_index: 1 }, { unique: true });
AzureSpeechUsageSchema.index({ created_at: -1, _id: -1 });
