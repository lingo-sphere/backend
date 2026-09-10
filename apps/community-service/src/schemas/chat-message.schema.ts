// Schema Mongoose định nghĩa cấu trúc dữ liệu tin nhắn phòng chat.
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type ChatMessageDocument = ChatMessage & Document;
export type ChatMessageModel = SoftDeleteModel<ChatMessageDocument>;

export enum ChatMemberRole {
  ADMIN = 'ADMIN',
  MODERATOR = 'MODERATOR',
  MEMBER = 'MEMBER',
}

export enum ChatMemberBadge {
  ADMIN = 'ADMIN',
  MODERATOR = 'MODERATOR',
  PRO = 'PRO',
  LEARNER = 'LEARNER',
}

@Schema({
  collection: 'chat_messages',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class ChatMessage {
  _id?: Types.ObjectId | string;

  @Prop({ required: true, index: true, default: 'general-lounge' })
  room_code: string;

  @Prop({ required: true, index: true })
  sender_id: string;

  @Prop({ required: true })
  sender_name: string;

  @Prop({ required: false })
  sender_avatar?: string;

  @Prop({ required: true, enum: ChatMemberRole, default: ChatMemberRole.MEMBER })
  sender_role: string;

  @Prop({ required: true, enum: ChatMemberBadge, default: ChatMemberBadge.LEARNER })
  sender_badge: string;

  @Prop({ required: false, default: 1 })
  sender_level: number;

  @Prop({ required: true })
  content: string;

  @Prop({ type: [String], default: [] })
  attachments: string[];

  @Prop({
    type: {
      message_id: { type: String, required: true },
      sender_name: { type: String, required: true },
      content: { type: String, required: true },
    },
    required: false,
  })
  reply_to?: {
    message_id: string;
    sender_name: string;
    content: string;
  };

  @Prop({ default: false })
  is_pinned: boolean;

  @Prop({ default: false, index: true })
  is_deleted: boolean;

  @Prop({ required: false })
  deleted_by?: string;

  @Prop({ required: false })
  deleted_at?: Date;
}

export const ChatMessageSchema = SchemaFactory.createForClass(ChatMessage);
ChatMessageSchema.plugin(softDeletePlugin);
ChatMessageSchema.index({ room_code: 1, created_at: -1 });
