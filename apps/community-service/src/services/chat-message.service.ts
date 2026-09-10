// Service xử lý lưu trữ, truy vấn lịch sử, xóa mềm và ghim tin nhắn.
import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { ChatMessage, ChatMessageModel } from '@apps/community-service/src/schemas/chat-message.schema';
import { SendMessageDto } from '@apps/community-service/src/dto/send-message.dto';

export interface ChatSenderContext {
  user_id: string;
  sender_name: string;
  sender_avatar?: string;
  sender_role: string;
  sender_badge: string;
  sender_level?: number;
}

export interface PaginatedMessagesResult {
  messages: ChatMessage[];
  next_cursor?: string;
  has_more: boolean;
}

@Injectable()
export class ChatMessageService {
  constructor(
    @InjectModel(ChatMessage.name) private readonly chatMessageModel: ChatMessageModel,
  ) {}

  async getMessages(
    roomCode: string = 'general-lounge',
    limit: number = 50,
    beforeId?: string,
    order: 'asc' | 'desc' = 'asc',
  ): Promise<PaginatedMessagesResult> {
    const take = Math.min(Math.max(limit, 1), 100);
    const filter: Record<string, unknown> = { room_code: roomCode };

    if (beforeId && Types.ObjectId.isValid(beforeId)) {
      filter._id = { $lt: new Types.ObjectId(beforeId) };
    }

    const docs = await this.chatMessageModel
      .find(filter)
      .sort({ created_at: -1 })
      .limit(take + 1)
      .exec();

    const hasMore = docs.length > take;
    const pagedDocs = hasMore ? docs.slice(0, take) : docs;
    const nextCursor = hasMore && pagedDocs.length > 0 ? (pagedDocs[pagedDocs.length - 1] as unknown as { _id: Types.ObjectId })._id.toString() : undefined;

    return {
      messages: order === 'desc' ? pagedDocs : pagedDocs.reverse(),
      next_cursor: nextCursor,
      has_more: hasMore,
    };
  }

  async createMessage(roomCode: string = 'general-lounge', sender: ChatSenderContext, dto: SendMessageDto): Promise<ChatMessage> {
    let replyPayload: { message_id: string; sender_name: string; content: string } | undefined = undefined;

    if (dto.reply_to_message_id && Types.ObjectId.isValid(dto.reply_to_message_id)) {
      const parentMsg = await this.chatMessageModel.findById(dto.reply_to_message_id).exec();
      if (parentMsg && !parentMsg.is_deleted) {
        replyPayload = {
          message_id: dto.reply_to_message_id,
          sender_name: parentMsg.sender_name,
          content: parentMsg.content.length > 100 ? `${parentMsg.content.substring(0, 100)}...` : parentMsg.content,
        };
      }
    }

    const newMessage = await this.chatMessageModel.create({
      room_code: roomCode,
      sender_id: sender.user_id,
      sender_name: sender.sender_name,
      sender_avatar: sender.sender_avatar,
      sender_role: sender.sender_role,
      sender_badge: sender.sender_badge,
      sender_level: sender.sender_level || 1,
      content: dto.content,
      attachments: dto.attachments || [],
      reply_to: replyPayload,
      is_deleted: false,
      is_pinned: false,
    });

    return newMessage;
  }

  async deleteMessage(messageId: string, deletedByUserId: string, isAdminOrMod: boolean): Promise<ChatMessage> {
    if (!Types.ObjectId.isValid(messageId)) {
      throw new NotFoundException('ID tin nhắn không hợp lệ');
    }

    const msg = await this.chatMessageModel.findById(messageId).exec();
    if (!msg) {
      throw new NotFoundException('Không tìm thấy tin nhắn');
    }

    if (!isAdminOrMod && msg.sender_id !== deletedByUserId) {
      throw new ForbiddenException('Bạn không có quyền xóa tin nhắn này');
    }

    msg.is_deleted = true;
    msg.deleted_by = deletedByUserId;
    msg.deleted_at = new Date();
    await msg.save();

    return msg;
  }

  async setPinnedStatus(messageId: string, isPinned: boolean): Promise<ChatMessage> {
    if (!Types.ObjectId.isValid(messageId)) {
      throw new NotFoundException('ID tin nhắn không hợp lệ');
    }

    const msg = await this.chatMessageModel.findByIdAndUpdate(
      messageId,
      { $set: { is_pinned: isPinned } },
      { new: true },
    ).exec();

    if (!msg) {
      throw new NotFoundException('Không tìm thấy tin nhắn');
    }
    return msg;
  }

  async getPinnedMessages(roomCode: string = 'general-lounge'): Promise<ChatMessage[]> {
    return this.chatMessageModel
      .find({ room_code: roomCode, is_pinned: true, is_deleted: false })
      .sort({ created_at: -1 })
      .limit(10)
      .exec();
  }
}
