/**
 * @file ai-chat-conversation.schema.ts
 * @description DTO giao tiếp với trợ lý học tập AI thông minh
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type AiChatConversationDocument = AiChatConversation & Document;

@Schema({
  collection: 'ai_chat_conversations',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class AiChatConversation {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: false })
  title: string;

  @Prop({ required: true })
  session_type: string;

  @Prop({ type: Object, required: false })
  context: Record<string, any>;

  @Prop({ default: 0 })
  total_messages: number;

  @Prop({ required: false })
  total_tokens: number;

  @Prop({ default: 'ACTIVE' })
  status: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const AiChatConversationSchema = SchemaFactory.createForClass(AiChatConversation);
AiChatConversationSchema.plugin(softDeletePlugin);
