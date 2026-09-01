/**
 * @file ai-chat-message.schema.ts
 * @description DTO giao tiếp với trợ lý học tập AI thông minh
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type AiChatMessageDocument = AiChatMessage & Document;

export enum AiChatSenderType {
  USER = 'USER',
  AI = 'AI',
}

export enum AiChatMessageType {
  TEXT = 'TEXT',
  IMAGE = 'IMAGE',
  AUDIO = 'AUDIO',
}

@Schema({
  collection: 'ai_chat_messages',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class AiChatMessage {
  @Prop({ required: true, index: true })
  session_id: string;

  @Prop({ required: false, index: true })
  user_id: string;

  @Prop({ default: false, index: true })
  is_premium_at_time: boolean;

  @Prop({ required: false })
  plan_type_at_time: string;

  @Prop({ required: true, enum: AiChatSenderType, index: true })
  sender_type: string;

  @Prop({ required: true })
  message: string;

  @Prop({ required: true, enum: AiChatMessageType, default: AiChatMessageType.TEXT })
  message_type: string;

  @Prop({ type: Object, default: {} })
  ai_metadata: Record<string, any>;

  @Prop({ type: Object, required: false })
  translation_data: Record<string, any>;

  @Prop({ required: false })
  user_rating: number;

  @Prop({ required: false })
  user_feedback: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const AiChatMessageSchema = SchemaFactory.createForClass(AiChatMessage);
AiChatMessageSchema.plugin(softDeletePlugin);

AiChatMessageSchema.index({ session_id: 1, created_at: 1 });
AiChatMessageSchema.index({ user_id: 1, created_at: -1 });
