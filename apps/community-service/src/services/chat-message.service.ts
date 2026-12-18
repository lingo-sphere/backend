// Service xử lý lưu trữ, truy vấn lịch sử, xóa mềm và ghim tin nhắn.
import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { normalizeToRelativePath } from '@libs/common/src';
import {
  ChatMessage,
  ChatMessageDocument,
  ChatMessageModel,
} from '@apps/community-service/src/schemas/chat-message.schema';
import { SendMessageDto } from '@apps/community-service/src/dto/send-message.dto';
import {
  CommunityMember,
  CommunityMemberModel,
} from '@apps/community-service/src/schemas/community-member.schema';

export interface ChatSenderContext {
  user_id: string;
  sender_name: string;
  sender_avatar?: string;
  sender_role: string;
  sender_badge: string;
}

export interface PaginatedMessagesResult {
  messages: ChatMessage[];
  next_cursor?: string;
  has_more: boolean;
}

@Injectable()
export class ChatMessageService {
  constructor(
    @InjectModel(ChatMessage.name)
    private readonly chatMessageModel: ChatMessageModel,
    @InjectModel(CommunityMember.name)
    private readonly communityMemberModel: CommunityMemberModel,
  ) {}

  private async withCurrentProfiles(
    messages: ChatMessage[],
  ): Promise<ChatMessage[]> {
    if (!messages.length) return messages;
    const members = await this.communityMemberModel
      .find({
        user_id: {
          $in: [...new Set(messages.map((message) => message.sender_id))],
        },
      })
      .select('user_id user_name user_avatar')
      .lean()
      .exec();
    const profiles = new Map<
      string,
      Pick<CommunityMember, 'user_name' | 'user_avatar'>
    >(
      members.map((member) => [
        member.user_id,
        { user_name: member.user_name, user_avatar: member.user_avatar },
      ]),
    );
    return messages.map((message) => {
      const profile = profiles.get(message.sender_id);
      if (!profile) return message;
      const document = message as ChatMessageDocument;
      const plain =
        typeof document.toObject === 'function' ? document.toObject() : message;
      return {
        ...plain,
        sender_name: profile.user_name,
        sender_avatar: profile.user_avatar || '',
      };
    });
  }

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
    const nextCursor =
      hasMore && pagedDocs.length > 0
        ? (
            pagedDocs[pagedDocs.length - 1] as unknown as {
              _id: Types.ObjectId;
            }
          )._id.toString()
        : undefined;

    return {
      messages: await this.withCurrentProfiles(
        order === 'desc' ? pagedDocs : pagedDocs.reverse(),
      ),
      next_cursor: nextCursor,
      has_more: hasMore,
    };
  }

  async createMessage(
    roomCode: string = 'general-lounge',
    sender: ChatSenderContext,
    dto: SendMessageDto,
  ): Promise<ChatMessage> {
    let replyPayload:
      | { message_id: string; sender_name: string; content: string }
      | undefined = undefined;

    if (
      dto.reply_to_message_id &&
      Types.ObjectId.isValid(dto.reply_to_message_id)
    ) {
      const parentMsg = await this.chatMessageModel
        .findById(dto.reply_to_message_id)
        .exec();
      if (parentMsg && !parentMsg.is_deleted) {
        replyPayload = {
          message_id: dto.reply_to_message_id,
          sender_name: parentMsg.sender_name,
          content:
            parentMsg.content.length > 100
              ? `${parentMsg.content.substring(0, 100)}...`
              : parentMsg.content,
        };
      }
    }

    const newMessage = await this.chatMessageModel.create({
      room_code: roomCode,
      sender_id: sender.user_id,
      sender_name: sender.sender_name,
      sender_avatar: sender.sender_avatar
        ? normalizeToRelativePath(sender.sender_avatar)
        : undefined,
      sender_role: sender.sender_role,
      sender_badge: sender.sender_badge,
      content: dto.content?.trim() || '',
      attachments: (dto.attachments || []).map(
        (att) => normalizeToRelativePath(att) || att,
      ),
      reply_to: replyPayload,
      is_deleted: false,
      is_pinned: false,
    });

    return newMessage;
  }

  async deleteMessage(
    messageId: string,
    deletedByUserId: string,
    isAdminOrMod: boolean,
  ): Promise<ChatMessage> {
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

  async setPinnedStatus(
    messageId: string,
    isPinned: boolean,
  ): Promise<ChatMessage> {
    if (!Types.ObjectId.isValid(messageId)) {
      throw new NotFoundException('ID tin nhắn không hợp lệ');
    }

    const msg = await this.chatMessageModel
      .findByIdAndUpdate(
        messageId,
        { $set: { is_pinned: isPinned } },
        { new: true },
      )
      .exec();

    if (!msg) {
      throw new NotFoundException('Không tìm thấy tin nhắn');
    }
    return msg;
  }

  /**
   * Tin ghim theo đúng thứ tự ghim của phòng (cũ → mới). Khi không truyền danh sách id
   * thì dùng cờ is_pinned (dữ liệu cũ).
   */
  async getPinnedMessages(
    roomCode: string = 'general-lounge',
    orderedIds?: string[],
  ): Promise<ChatMessage[]> {
    if (!orderedIds) {
      const docs = await this.chatMessageModel
        .find({ room_code: roomCode, is_pinned: true, is_deleted: false })
        .sort({ created_at: 1 })
        .limit(10)
        .exec();
      return this.withCurrentProfiles(docs);
    }
    const validIds = orderedIds.filter((id) => Types.ObjectId.isValid(id));
    if (!validIds.length) return [];
    const docs = await this.chatMessageModel
      .find({
        _id: { $in: validIds.map((id) => new Types.ObjectId(id)) },
        is_deleted: false,
      })
      .exec();
    const order = new Map(validIds.map((id, index) => [id, index]));
    return this.withCurrentProfiles(
      docs.sort(
        (a, b) =>
          (order.get(String(a._id)) ?? 0) - (order.get(String(b._id)) ?? 0),
      ),
    );
  }

  /**
   * Đồng bộ cờ is_pinned với danh sách ghim của phòng (tối đa 3): tin bị đẩy khỏi danh sách
   * khi ghim tin thứ 4 cũng phải bỏ cờ, nếu không sẽ vẫn hiện là "đã ghim".
   */
  async syncPinnedFlags(roomCode: string, pinnedIds: string[]): Promise<void> {
    const keep = pinnedIds
      .filter((id) => Types.ObjectId.isValid(id))
      .map((id) => new Types.ObjectId(id));
    await this.chatMessageModel
      .updateMany(
        { room_code: roomCode, is_pinned: true, _id: { $nin: keep } },
        { $set: { is_pinned: false } },
      )
      .exec();
  }

  async toggleReaction(
    messageId: string,
    user: { user_id: string; user_name: string; user_avatar?: string },
    emoji: string,
    action?: 'add' | 'remove',
  ): Promise<ChatMessage['reactions']> {
    if (!Types.ObjectId.isValid(messageId)) {
      throw new NotFoundException('ID tin nhắn không hợp lệ');
    }

    const cleanEmoji = emoji?.trim();
    if (!cleanEmoji) {
      throw new NotFoundException('Emoji không hợp lệ');
    }

    const msg = await this.chatMessageModel.findById(messageId).exec();
    if (!msg || msg.is_deleted) {
      throw new NotFoundException(
        'Không tìm thấy tin nhắn hoặc tin nhắn đã bị xóa',
      );
    }

    const reactions = msg.reactions || [];
    const existingIndex = reactions.findIndex((r) => r.emoji === cleanEmoji);

    if (action === 'remove') {
      if (existingIndex > -1) {
        const reaction = reactions[existingIndex];
        const userIndex = (reaction.users || []).findIndex(
          (u) => u.user_id === user.user_id,
        );
        if (userIndex > -1) {
          const u = reaction.users[userIndex];
          const userRemovedCount = u.count ?? 1;
          reaction.users.splice(userIndex, 1);
          reaction.user_ids = reaction.user_ids.filter(
            (id) => id !== user.user_id,
          );
          reaction.count = Math.max(0, reaction.count - userRemovedCount);
          if (reaction.count === 0 || reaction.users.length === 0) {
            reactions.splice(existingIndex, 1);
          }
        }
      }
    } else {
      const MAX_PER_USER_PER_MESSAGE = 30;
      let totalUserReactionsOnMsg = 0;
      for (const r of reactions) {
        const found = (r.users || []).find((u) => u.user_id === user.user_id);
        if (found) {
          totalUserReactionsOnMsg += found.count ?? 1;
        }
      }

      if (totalUserReactionsOnMsg < MAX_PER_USER_PER_MESSAGE) {
        if (existingIndex > -1) {
          const reaction = reactions[existingIndex];
          if (!reaction.users) reaction.users = [];
          const existingUser = reaction.users.find(
            (u) => u.user_id === user.user_id,
          );

          if (existingUser) {
            existingUser.count = (existingUser.count ?? 1) + 1;
            existingUser.user_name = user.user_name || existingUser.user_name;
            if (user.user_avatar) existingUser.user_avatar = user.user_avatar;
          } else {
            reaction.users.push({
              user_id: user.user_id,
              user_name: user.user_name,
              user_avatar: user.user_avatar,
              count: 1,
            });
            if (!reaction.user_ids.includes(user.user_id)) {
              reaction.user_ids.push(user.user_id);
            }
          }
          reaction.count = (reaction.count ?? 0) + 1;
        } else {
          reactions.push({
            emoji: cleanEmoji,
            count: 1,
            user_ids: [user.user_id],
            users: [
              {
                user_id: user.user_id,
                user_name: user.user_name,
                user_avatar: user.user_avatar,
                count: 1,
              },
            ],
          });
        }
      }
    }

    msg.reactions = reactions;
    msg.markModified('reactions');
    await msg.save();

    return msg.reactions;
  }
}
