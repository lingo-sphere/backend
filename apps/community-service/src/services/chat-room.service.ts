// Service quản lý cấu hình và trạng thái phòng chat chung.
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { ChatRoom, ChatRoomModel } from '@apps/community-service/src/schemas/chat-room.schema';
import { UpdateRoomSettingDto } from '@apps/community-service/src/dto/update-room-setting.dto';

@Injectable()
export class ChatRoomService {
  constructor(
    @InjectModel(ChatRoom.name) private readonly chatRoomModel: ChatRoomModel,
  ) {}

  async getOrCreateGeneralRoom(): Promise<ChatRoom> {
    let room = await this.chatRoomModel.findOne({ room_code: 'general-lounge' }).populate('pinned_message_ids').exec();
    if (!room) {
      room = await this.chatRoomModel.create({
        room_code: 'general-lounge',
        title: 'Kênh thảo luận chung LingoSphere',
        is_chat_enabled: true,
        slow_mode_seconds: 0,
        pinned_message_ids: [],
      });
    }
    return room;
  }

  async updateRoomSettings(dto: UpdateRoomSettingDto): Promise<ChatRoom> {
    const room = await this.chatRoomModel.findOneAndUpdate(
      { room_code: 'general-lounge' },
      { $set: dto },
      { new: true, upsert: true },
    ).populate('pinned_message_ids').exec();
    return room;
  }

  async updateRoomTitle(rawTitle: string): Promise<ChatRoom> {
    const trimmed = typeof rawTitle === 'string' ? rawTitle.trim() : '';
    if (trimmed.length < 3 || trimmed.length > 100) {
      throw new BadRequestException('Tên nhóm phải có độ dài từ 3 đến 100 ký tự');
    }

    const room = await this.chatRoomModel.findOneAndUpdate(
      { room_code: 'general-lounge' },
      {
        $set: { title: trimmed },
        $setOnInsert: {
          room_code: 'general-lounge',
          is_chat_enabled: true,
          slow_mode_seconds: 0,
          pinned_message_ids: [],
        },
      },
      { new: true, upsert: true },
    ).populate('pinned_message_ids').exec();
    return room;
  }

  /** Danh sách id tin ghim dạng chuỗi theo thứ tự ghim (cũ → mới), dù trường đã populate hay chưa. */
  pinnedIdsOf(room: ChatRoom | null | undefined): string[] {
    const raw = (room?.pinned_message_ids || []) as unknown[];
    return raw
      .map((item) => {
        if (!item) return '';
        if (typeof item === 'object' && '_id' in (item as Record<string, unknown>)) {
          return String((item as { _id: unknown })._id);
        }
        return String(item);
      })
      .filter(Boolean);
  }

  async isPinned(messageId: string): Promise<boolean> {
    if (!Types.ObjectId.isValid(messageId)) return false;
    const exists = await this.chatRoomModel
      .exists({ room_code: 'general-lounge', pinned_message_ids: new Types.ObjectId(messageId) })
      .exec();
    return Boolean(exists);
  }

  async pinMessage(messageId: string): Promise<ChatRoom> {
    const objectId = new Types.ObjectId(messageId);
    const room = await this.chatRoomModel.findOne({ room_code: 'general-lounge' }).exec();
    if (!room) {
      throw new NotFoundException('Không tìm thấy phòng chat');
    }

    const currentPins = room.pinned_message_ids.map((id) => id.toString());
    if (!currentPins.includes(messageId)) {
      if (currentPins.length >= 3) {
        room.pinned_message_ids.shift();
      }
      room.pinned_message_ids.push(objectId);
      await room.save();
    }
    return room;
  }

  async unpinMessage(messageId: string): Promise<ChatRoom> {
    const room = await this.chatRoomModel.findOneAndUpdate(
      { room_code: 'general-lounge' },
      { $pull: { pinned_message_ids: new Types.ObjectId(messageId) } },
      { new: true },
    ).populate('pinned_message_ids').exec();
    if (!room) {
      throw new NotFoundException('Không tìm thấy phòng chat');
    }
    return room;
  }
}
