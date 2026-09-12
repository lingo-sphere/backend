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

  @Prop({ required: false, default: '' })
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

  @Prop({
    type: [
      {
        emoji: { type: String, required: true },
        count: { type: Number, required: true, default: 1 },
        user_ids: { type: [String], required: true, default: [] },
        users: {
          type: [
            {
              user_id: { type: String, required: true },
              user_name: { type: String, required: true },
              user_avatar: { type: String, required: false },
              count: { type: Number, required: false, default: 1 },
            },
          ],
          default: [],
        },
      },
    ],
    default: [],
  })
  reactions: {
    emoji: string;
    count: number;
    user_ids: string[];
    users: {
      user_id: string;
      user_name: string;
      user_avatar?: string;
      count?: number;
    }[];
  }[];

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
