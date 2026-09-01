/**
 * @file ai-chat-session.schema.ts
 * @description DTO giao tiếp với trợ lý học tập AI thông minh
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type AiChatSessionDocument = AiChatSession & Document;

export enum AiChatSessionType {
  TUTOR = 'TUTOR',
  GRAMMAR = 'GRAMMAR',
  VOCABULARY = 'VOCABULARY',
  TOEIC = 'TOEIC',
  GENERAL = 'GENERAL',
}

export enum AiChatSessionStatus {
  ACTIVE = 'ACTIVE',
  ENDED = 'ENDED',
}

@Schema({
  collection: 'ai_chat_sessions',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class AiChatSession {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ default: false, index: true })
  is_premium_at_time: boolean;

  @Prop({ required: false })
  plan_type_at_time: string;

  @Prop({ required: false, default: 'Cuộc trò chuyện với Gia sư AI' })
  title: string;

  @Prop({ required: true, enum: AiChatSessionType, default: AiChatSessionType.TUTOR, index: true })
  session_type: string;

  @Prop({ type: Object, default: {} })
  context: Record<string, any>;

  @Prop({ default: 0 })
  total_messages: number;

  @Prop({ default: 0 })
  total_tokens: number;

  @Prop({ default: 0 })
  total_cost_usd: number;

  @Prop({ required: true, enum: AiChatSessionStatus, default: AiChatSessionStatus.ACTIVE, index: true })
  status: string;

  @Prop({ default: () => new Date() })
  started_at: Date;

  @Prop({ required: false })
  ended_at: Date;

  @Prop({ required: false })
  last_message_at: Date;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const AiChatSessionSchema = SchemaFactory.createForClass(AiChatSession);
AiChatSessionSchema.plugin(softDeletePlugin);
AiChatSessionSchema.index({ user_id: 1, session_type: 1, status: 1 });
