// Controller tiếp nhận và điều phối các yêu cầu REST API cho dịch vụ cộng đồng.
import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { IncomingHttpHeaders } from 'http';
import { CommunityMemberService } from '@apps/community-service/src/services/community-member.service';
import { ChatMessageService } from '@apps/community-service/src/services/chat-message.service';
import { ChatRoomService } from '@apps/community-service/src/services/chat-room.service';
import { CommunityChatGateway } from '@apps/community-service/src/gateways/community-chat.gateway';
import { UpdateRoomSettingDto } from '@apps/community-service/src/dto/update-room-setting.dto';
import { UpdateRoomTitleDto } from '@apps/community-service/src/dto/update-room-title.dto';
import { SetModeratorDto } from '@apps/community-service/src/dto/manage-moderator.dto';
import { BanMemberDto, MuteMemberDto, KickMemberDto } from '@apps/community-service/src/dto/moderation-actions.dto';
import { ResponseMessage, User, IUser, isStaffRole } from '@libs/common/src';

@Controller('community')
export class CommunityServiceController {
  constructor(
    private readonly memberService: CommunityMemberService,
    private readonly messageService: ChatMessageService,
    private readonly roomService: ChatRoomService,
    private readonly chatGateway: CommunityChatGateway,
  ) {}

  @Get('eligibility')
  @ResponseMessage('Kiểm tra quyền gia nhập cộng đồng thành công')
  async checkEligibility(
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const userName = 'Học viên';
    const userAvatar = headers['x-user-avatar'] as string | undefined;
    return this.memberService.checkEligibility(user.user_id, user.role, userName, userAvatar);
  }

  @Get('room')
  @ResponseMessage('Lấy thông tin phòng chat thành công')
  async getRoom() {
    return this.roomService.getOrCreateGeneralRoom();
  }

  @Put('room/settings')
  @ResponseMessage('Cập nhật cài đặt phòng chat thành công')
  async updateRoomSettings(@Body() dto: UpdateRoomSettingDto) {
    const updated = await this.roomService.updateRoomSettings(dto);
    if (this.chatGateway.server) {
      this.chatGateway.server.to('general-lounge').emit('room:setting_updated', JSON.parse(JSON.stringify(updated)));
    }
    return updated;
  }

  @Patch('room/title')
  @ResponseMessage('Đổi tên phòng chat cộng đồng thành công')
  async updateRoomTitle(@Body() dto: UpdateRoomTitleDto) {
    const updated = await this.roomService.updateRoomTitle(dto.title);
    if (this.chatGateway.server) {
      this.chatGateway.server.to('general-lounge').emit('room:setting_updated', JSON.parse(JSON.stringify(updated)));
    }
    return updated;
  }

  @Get('messages')
  @ResponseMessage('Lấy danh sách tin nhắn thành công')
  async getMessages(
    @Query('limit') limit?: string,
    @Query('before_id') beforeId?: string,
    @Query('order') order?: 'asc' | 'desc',
  ) {
    const parsedLimit = limit ? parseInt(limit, 10) : 50;
    return this.messageService.getMessages('general-lounge', parsedLimit, beforeId, order);
  }

  @Get('messages/pinned')
  @ResponseMessage('Lấy danh sách tin nhắn ghim thành công')
  async getPinnedMessages() {
    const room = await this.roomService.getOrCreateGeneralRoom();
    return this.messageService.getPinnedMessages('general-lounge', this.roomService.pinnedIdsOf(room));
  }

  @Delete('messages/:id')
  @ResponseMessage('Xóa tin nhắn thành công')
  async deleteMessage(
    @Param('id') id: string,
    @User() user: IUser,
  ) {
    const isAdminOrMod = isStaffRole(user?.role);
    const deleted = await this.messageService.deleteMessage(id, user.user_id, isAdminOrMod);
    if (this.chatGateway.server) {
      this.chatGateway.server.to('general-lounge').emit('message:deleted', {
        message_id: id,
        deleted_by: user.user_id,
      });
    }
    await this.chatGateway.unpinIfDeleted(id);
    return deleted;
  }

  @Post('messages/:id/pin')
  @ResponseMessage('Ghim tin nhắn thành công')
  async pinMessage(@Param('id') id: string) {
    const updated = await this.messageService.setPinnedStatus(id, true);
    const room = await this.roomService.pinMessage(id);
    const pinnedIds = this.roomService.pinnedIdsOf(room);
    await this.messageService.syncPinnedFlags('general-lounge', pinnedIds);
    if (this.chatGateway.server) {
      this.chatGateway.server.to('general-lounge').emit('message:pinned', {
        message_id: id,
        pinned_message_ids: pinnedIds,
        message: JSON.parse(JSON.stringify(updated)),
      });
    }
    return updated;
  }

  @Post('messages/:id/unpin')
  @ResponseMessage('Bỏ ghim tin nhắn thành công')
  async unpinMessage(@Param('id') id: string) {
    const updated = await this.messageService.setPinnedStatus(id, false);
    const room = await this.roomService.unpinMessage(id);
    if (this.chatGateway.server) {
      this.chatGateway.server.to('general-lounge').emit('message:unpinned', {
        message_id: id,
        pinned_message_ids: this.roomService.pinnedIdsOf(room),
        message: JSON.parse(JSON.stringify(updated)),
      });
    }
    return updated;
  }

  @Post('messages/:id/reactions')
  @ResponseMessage('Thao tác cảm xúc tin nhắn thành công')
  async toggleReaction(
    @Param('id') id: string,
    @Body('emoji') emoji: string,
    @Body('action') action: 'add' | 'remove' | undefined,
    @User() user: IUser,
  ) {
    const profile = await this.memberService.fetchUserProfile(user.user_id);
    const userName = profile?.full_name || 'Học viên';
    const userAvatar = profile?.avatar_url;
    const reactions = await this.messageService.toggleReaction(
      id,
      {
        user_id: user?.user_id,
        user_name: userName,
        user_avatar: userAvatar,
      },
      emoji,
      action,
    );
    if (this.chatGateway.server) {
      this.chatGateway.server.to('general-lounge').emit('message:reaction', {
        message_id: id,
        reactions,
      });
    }
    return { reactions };
  }

  @Post('moderators')
  @ResponseMessage('Bổ nhiệm phó nhóm thành công')
  async setModerator(@Body() dto: SetModeratorDto) {
    const result = await this.memberService.setModerator(dto);
    if (this.chatGateway.server) {
      this.chatGateway.server.to('general-lounge').emit('member:moderator_updated', {
        user_id: dto.user_id,
        role: 'MODERATOR',
        moderator_permissions: result.moderator_permissions,
      });
    }
    return result;
  }

  @Delete('moderators/:userId')
  @ResponseMessage('Tước quyền phó nhóm thành công')
  async removeModerator(@Param('userId') userId: string) {
    const result = await this.memberService.removeModerator(userId);
    if (this.chatGateway.server) {
      this.chatGateway.server.to('general-lounge').emit('member:moderator_updated', {
        user_id: userId,
        role: 'MEMBER',
        moderator_permissions: null,
      });
    }
    return result;
  }

  @Get('moderators')
  @ResponseMessage('Lấy danh sách phó nhóm thành công')
  async getModerators() {
    return this.memberService.getAllModerators();
  }

  @Get('banned-members')
  @ResponseMessage('Lấy danh sách thành viên bị cấm/phạt thành công')
  async getBannedMembers() {
    return this.memberService.getBannedAndMutedMembers();
  }

  @Post('ban')
  @ResponseMessage('Cấm học viên tham gia phòng chat thành công')
  async banMember(
    @Body() dto: BanMemberDto,
    @User() user: IUser,
  ) {
    const banned = await this.memberService.banMember(
      dto.target_user_id,
      dto.reason,
      user.user_id,
      dto.user_name,
      dto.user_avatar,
    );
    this.chatGateway.banUserSockets(
      dto.target_user_id,
      'Bạn đã bị cấm tham gia cộng đồng LingoSphere vĩnh viễn',
      dto.reason,
    );
    if (this.chatGateway.server) {
      this.chatGateway.server.to('general-lounge').emit('member:banned_announcement', {
        target_user_id: dto.target_user_id,
      });
    }
    return banned;
  }

  @Post('mute')
  @ResponseMessage('Tắt tiếng thành viên thành công')
  async muteMember(
    @Body() dto: MuteMemberDto,
    @User() user: IUser,
  ) {
    const muted = await this.memberService.muteMember(
      dto.target_user_id,
      dto.duration_minutes,
      dto.reason,
      user.user_id,
      dto.user_name,
      dto.user_avatar,
    );
    if (this.chatGateway.server) {
      this.chatGateway.server.to('general-lounge').emit('member:muted', {
        target_user_id: dto.target_user_id,
        muted_until: muted.muted_until,
      });
    }
    return muted;
  }

  @Post('kick')
  @ResponseMessage('Trục xuất thành viên khỏi phòng chat thành công')
  async kickMember(
    @Body() dto: KickMemberDto,
    @User() user: IUser,
  ) {
    const cooldown = dto.cooldown_minutes || 15;
    const kicked = await this.memberService.kickMember(
      dto.target_user_id,
      cooldown,
      dto.reason,
      user.user_id,
      dto.user_name,
      dto.user_avatar,
    );
    this.chatGateway.kickUserSockets(
      dto.target_user_id,
      dto.reason || 'Bạn đã bị đuổi khỏi phòng chat do vi phạm quy tắc',
      kicked.kicked_cooldown_until,
    );
    if (this.chatGateway.server) {
      this.chatGateway.server.to('general-lounge').emit('member:kicked_announcement', {
        target_user_id: dto.target_user_id,
      });
    }
    return kicked;
  }

  @Post('unban/:userId')
  @ResponseMessage('Gỡ cấm thành viên thành công')
  async unbanMember(@Param('userId') userId: string) {
    const result = await this.memberService.unbanMember(userId);
    if (this.chatGateway.server) {
      this.chatGateway.server.to('general-lounge').emit('member:unbanned', {
        target_user_id: userId,
      });
    }
    return result;
  }

  @Post('unmute/:userId')
  @ResponseMessage('Mở khóa chat thành viên thành công')
  async unmuteMember(@Param('userId') userId: string) {
    const result = await this.memberService.unmuteMember(userId);
    if (this.chatGateway.server) {
      this.chatGateway.server.to('general-lounge').emit('member:unmuted', {
        target_user_id: userId,
      });
    }
    return result;
  }
}
