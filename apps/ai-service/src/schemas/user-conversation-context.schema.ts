/**
 * @file user-conversation-context.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể user-conversation-context
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type UserConversationContextDocument = UserConversationContext & Document;

@Schema({
  collection: 'user_conversation_contexts',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class UserConversationContext {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, index: true })
  session_id: string;

  @Prop({ required: true, default: 'TUTOR' })
  conversation_type: string;

  @Prop({ type: Object, default: {} })
  topic_context: Record<string, any>;

  @Prop({ type: Object, default: {} })
  vocabulary_context: Record<string, any>;

  @Prop({ type: Object, default: {} })
  grammar_context: Record<string, any>;

  @Prop({ type: Object, default: {} })
  practice_context: Record<string, any>;

  @Prop({ required: false })
  current_topic_id: string;

  @Prop({ type: [String], default: [] })
  current_lexical_ids: string[];

  @Prop({ type: [Object], default: [] })
  recent_messages: Record<string, any>[];

  @Prop({ type: [String], default: [] })
  user_questions: string[];

  @Prop({ type: [String], default: [] })
  ai_responses: string[];

  @Prop({ type: [String], default: [] })
  unresolved_questions: string[];

  @Prop({ required: false })
  context_summary: string;

  @Prop({ default: () => new Date() })
  last_updated: Date;

  @Prop({ required: false })
  expires_at: Date;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const UserConversationContextSchema = SchemaFactory.createForClass(UserConversationContext);
UserConversationContextSchema.plugin(softDeletePlugin);
UserConversationContextSchema.index({ user_id: 1, session_id: 1 });
