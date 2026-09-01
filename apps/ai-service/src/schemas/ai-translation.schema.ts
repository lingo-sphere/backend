/**
 * @file ai-translation.schema.ts
 * @description DTO dịch thuật ngữ cảnh và giải thích ngữ pháp bằng AI
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type AiTranslationSessionDocument = AiTranslationSession & Document;
export type AiTranslationMemoryDocument = AiTranslationMemory & Document;

export enum AiTranslationStatus {
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
}

@Schema({
  collection: 'ai_translation_sessions',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class AiTranslationSession {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ default: false, index: true })
  is_premium_at_time: boolean;

  @Prop({ required: false })
  plan_type_at_time: string;

  @Prop({ required: true })
  source_text: string;

  @Prop({ required: true, default: 'en' })
  source_language: string;

  @Prop({ required: true, default: 'vi' })
  target_language: string;

  @Prop({ required: false })
  translated_text: string;

  @Prop({ required: false })
  context_explanation: string;

  @Prop({ required: false })
  requested_tone: string;

  @Prop({ default: 0 })
  word_count: number;

  @Prop({ default: 0 })
  character_count: number;

  @Prop({ required: false })
  model_id: string;

  @Prop({ default: 0 })
  tokens_used: number;

  @Prop({ default: 0 })
  cost_usd: number;

  @Prop({ required: true, enum: AiTranslationStatus, default: AiTranslationStatus.PENDING, index: true })
  status: string;

  @Prop({ required: false })
  error_message: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const AiTranslationSessionSchema = SchemaFactory.createForClass(AiTranslationSession);
AiTranslationSessionSchema.plugin(softDeletePlugin);
AiTranslationSessionSchema.index({ user_id: 1, created_at: -1 });

@Schema({
  collection: 'ai_translation_memory',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class AiTranslationMemory {
  @Prop({ required: false, index: true })
  user_id: string;

  @Prop({ required: true })
  source_text: string;

  @Prop({ required: true, index: true, default: 'en' })
  source_language: string;

  @Prop({ required: true })
  translated_text: string;

  @Prop({ required: true, index: true, default: 'vi' })
  target_language: string;

  @Prop({ required: false })
  context_category: string;

  @Prop({ default: false, index: true })
  is_verified: boolean;

  @Prop({ required: false })
  verification_status: string;

  @Prop({ default: 1 })
  usage_count: number;

  @Prop({ required: false })
  last_used_at: Date;

  @Prop({ required: false })
  model_id: string;

  @Prop({ default: 1.0 })
  quality_score: number;

  @Prop({ required: false })
  vector_id: string;

  @Prop({ default: false, index: true })
  is_shared: boolean;

  @Prop({ default: false })
  is_public: boolean;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const AiTranslationMemorySchema = SchemaFactory.createForClass(AiTranslationMemory);
AiTranslationMemorySchema.plugin(softDeletePlugin);
AiTranslationMemorySchema.index({ source_language: 1, target_language: 1, is_verified: 1 });
