// Schema Mongoose định nghĩa cấu trúc dữ liệu phòng chat chung.
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type ChatRoomDocument = ChatRoom & Document;
export type ChatRoomModel = SoftDeleteModel<ChatRoomDocument>;

@Schema({
  collection: 'chat_rooms',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class ChatRoom {
  _id?: Types.ObjectId | string;

  @Prop({ required: true, unique: true, index: true, default: 'general-lounge' })
  room_code: string;

  @Prop({ required: true, default: 'Kênh thảo luận chung LingoSphere' })
  title: string;

  @Prop({ default: true })
  is_chat_enabled: boolean;

  @Prop({ default: 0 })
  slow_mode_seconds: number;

  @Prop({ type: [{ type: Types.ObjectId, ref: 'ChatMessage' }], default: [] })
  pinned_message_ids: Types.ObjectId[];
}

export const ChatRoomSchema = SchemaFactory.createForClass(ChatRoom);
ChatRoomSchema.plugin(softDeletePlugin);
