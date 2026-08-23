import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type AiEvaluationResultDocument = AiEvaluationResult & Document;

export enum AiSourceService {
  PRACTICE = 'PRACTICE',
  EXAM = 'EXAM',
  VOCABULARY = 'VOCABULARY',
  COURSE = 'COURSE',
}

export enum AiSourceType {
  SPEAKING_ATTEMPT = 'SPEAKING_ATTEMPT',
  WRITING_SUBMISSION = 'WRITING_SUBMISSION',
  LISTENING_ATTEMPT = 'LISTENING_ATTEMPT',
  LISTENING_BLANK_ATTEMPT = 'LISTENING_BLANK_ATTEMPT',
  VOCABULARY_ATTEMPT = 'VOCABULARY_ATTEMPT',
  TOEIC_ATTEMPT = 'TOEIC_ATTEMPT',
  GRAMMAR_ATTEMPT = 'GRAMMAR_ATTEMPT',
}

export enum AiEvaluationType {
  SPEAKING = 'SPEAKING',
  PRONUNCIATION = 'PRONUNCIATION',
  WRITING = 'WRITING',
  LISTENING = 'LISTENING',
  VOCABULARY = 'VOCABULARY',
  GRAMMAR = 'GRAMMAR',
  TOEIC_ANALYSIS = 'TOEIC_ANALYSIS',
}

export enum AiEvaluationStatus {
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
}

@Schema({
  collection: 'ai_evaluation_results',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class AiEvaluationResult {
  @Prop({ required: true, index: true })
  user_id: string;

  // Premium tracking (snapshot at creation time)
  @Prop({ default: false, index: true })
  is_premium_at_time: boolean;

  @Prop({ required: false, index: true })
  plan_type_at_time: string; // FREE, BASIC, PREMIUM, PREMIUM_PLUS

  @Prop({ required: false })
  subscription_plan_id_at_time: string;

  // Source identification - Generic reference
  @Prop({ required: true, enum: AiSourceService, index: true })
  source_service: string;

  @Prop({ required: true, enum: AiSourceType, index: true })
  source_type: string;

  @Prop({ required: true, index: true })
  source_id: string;

  // Evaluation details
  @Prop({ required: true, enum: AiEvaluationType, index: true })
  evaluation_type: string;

  // Input/Output data
  @Prop({ type: Object, required: true })
  input_data: Record<string, any>; // audio_transcription, text, rubric, prompt, etc.

  @Prop({ type: Object, required: true, default: {} })
  output_data: Record<string, any>; // scores, band, feedback, errors, suggestions

  // Model & Prompt
  @Prop({ required: false })
  model_id: string;

  @Prop({ required: false })
  prompt_id: string;

  // Tokens & Cost
  @Prop({ default: 0 })
  tokens_used: number;

  @Prop({ default: 0 })
  input_tokens: number;

  @Prop({ default: 0 })
  output_tokens: number;

  @Prop({ default: 0 })
  cost_usd: number;

  // Performance
  @Prop({ default: 0 })
  processing_time_ms: number;

  @Prop({ default: 0 })
  latency_ms: number;

  // Cache
  @Prop({ default: false })
  is_cached: boolean;

  @Prop({ required: false })
  cache_key: string;

  @Prop({ required: false })
  cached_at: Date;

  // Status
  @Prop({ required: true, enum: AiEvaluationStatus, default: AiEvaluationStatus.PENDING, index: true })
  status: string;

  @Prop({ required: false })
  error_message: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const AiEvaluationResultSchema = SchemaFactory.createForClass(AiEvaluationResult);
AiEvaluationResultSchema.plugin(softDeletePlugin);

AiEvaluationResultSchema.index({ user_id: 1, source_service: 1, source_type: 1 });
AiEvaluationResultSchema.index({ user_id: 1, is_premium_at_time: 1 });
AiEvaluationResultSchema.index({ status: 1, evaluation_type: 1 });
