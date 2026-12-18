// WebSocket Gateway tiếp nhận và điều phối luồng giao tiếp thời gian thực cho phòng chat cộng đồng.
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { CommunityMemberService } from '@apps/community-service/src/services/community-member.service';
import {
  ChatMessageService,
  ChatSenderContext,
} from '@apps/community-service/src/services/chat-message.service';
import { ChatRoomService } from '@apps/community-service/src/services/chat-room.service';
import { SendMessageDto } from '@apps/community-service/src/dto/send-message.dto';
import { RedisService } from '@libs/common/src';

interface SocketUserContext {
  user_id: string;
  user_name: string;
  user_avatar?: string;
  role: string;
  badge: string;
}

@WebSocketGateway({
  cors: {
    origin: '*',
    credentials: true,
  },
  namespace: '/',
})
export class CommunityChatGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(CommunityChatGateway.name);
  private readonly userSockets = new Map<string, Set<string>>();

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly memberService: CommunityMemberService,
    private readonly chatMessageService: ChatMessageService,
    private readonly chatRoomService: ChatRoomService,
    private readonly redisService: RedisService,
  ) {}

  /** Tin đã xóa không còn được ghim: gỡ khỏi danh sách ghim của phòng và báo cho mọi client. */
  async unpinIfDeleted(messageId: string) {
    try {
      if (!(await this.chatRoomService.isPinned(messageId))) return;
      await this.chatMessageService.setPinnedStatus(messageId, false);
      const room = await this.chatRoomService.unpinMessage(messageId);
      this.server?.to('general-lounge').emit('message:unpinned', {
        message_id: messageId,
        pinned_message_ids: this.chatRoomService.pinnedIdsOf(room),
      });
    } catch (err: unknown) {
      this.logger.warn(
        `[Socket] Không gỡ được ghim của tin đã xóa ${messageId}: ${(
          err as Error
        )?.message}`,
      );
    }
  }

  async handleConnection(client: Socket) {
    client.data.authPromise = (async () => {
      try {
        const authHeader = client.handshake.headers?.authorization;
        const rawToken =
          client.handshake.auth?.token ||
          (authHeader ? authHeader.replace(/^Bearer\s+/i, '') : undefined) ||
          (client.handshake.query?.token as string | undefined);

        if (!rawToken) {
          this.logger.warn(
            `[Socket] Connection rejected: No token provided for client ${client.id}`,
          );
          client.emit('auth:error', {
            message: 'Thiếu mã xác thực phiên đăng nhập',
          });
          client.disconnect();
          return;
        }

        const secret =
          this.configService.getOrThrow<string>('jwt.accessSecret');
        const payload = await this.jwtService.verifyAsync<{
          sub: string;
          user_id: string;
          email: string;
          role: string;
          name?: string;
          full_name?: string;
          avatar?: string;
          avatar_url?: string;
        }>(rawToken, { secret });

        const userId = payload.user_id;
        const userName = payload.full_name || 'Học viên';
        const userAvatar = payload.avatar_url;

        const eligibility = await this.memberService.checkEligibility(
          userId,
          payload.role,
          userName,
          userAvatar,
        );

        if (!eligibility.is_eligible) {
          this.logger.warn(
            `[Socket] Client ${client.id} (User: ${userId}) forbidden: ${eligibility.status}`,
          );
          client.emit('auth:forbidden', eligibility);
          client.disconnect();
          return;
        }

        const userContext: SocketUserContext = {
          user_id: userId,
          user_name: eligibility.member?.user_name || userName,
          user_avatar: eligibility.member
            ? eligibility.member.user_avatar
            : userAvatar,
          role: eligibility.member?.role || 'MEMBER',
          badge: eligibility.member?.badge || 'LEARNER',
        };

        client.data.user = userContext;

        if (!this.userSockets.has(userId)) {
          this.userSockets.set(userId, new Set());
        }
        this.userSockets.get(userId)?.add(client.id);

        await client.join('general-lounge');

        this.logger.log(
          `[Socket] Client connected: ${client.id} (User: ${userContext.user_name} - ${userId}) - Total online: ${this.userSockets.size}`,
        );

        this.server.to('general-lounge').emit('presence:online_count', {
          online_count: this.userSockets.size,
        });

        client.emit('auth:success', { user: userContext });
      } catch (err: unknown) {
        this.logger.warn(
          `[Socket] Auth failed for client ${client.id}: ${
            (err as Error)?.message || 'Invalid or expired token'
          }`,
        );
        client.emit('auth:error', {
          message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn',
        });
        client.disconnect();
      }
    })();

    await client.data.authPromise;
  }

  async handleDisconnect(client: Socket) {
    const user = client.data?.user as SocketUserContext | undefined;
    if (user && user.user_id) {
      const socketSet = this.userSockets.get(user.user_id);
      if (socketSet) {
        socketSet.delete(client.id);
        if (socketSet.size === 0) {
          this.userSockets.delete(user.user_id);
        }
      }
      this.logger.log(
        `[Socket] Client disconnected: ${client.id} (User: ${user.user_name} - ${user.user_id}) - Remaining online: ${this.userSockets.size}`,
      );
      this.server.to('general-lounge').emit('presence:online_count', {
        online_count: this.userSockets.size,
      });
    }
  }

  @SubscribeMessage('clock:sync')
  handleClockSync(@ConnectedSocket() client: Socket) {
    client.emit('clock:synced', { server_time: Date.now() });
  }

  @SubscribeMessage('send_message')
  async handleSendMessage(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: SendMessageDto,
  ) {
    if (!client.data?.user && client.data?.authPromise) {
      await client.data.authPromise;
    }

    const user = client.data?.user as SocketUserContext | undefined;
    if (!user) {
      client.emit('error', {
        message: 'Vui lòng xác thực trước khi gửi tin nhắn',
      });
      return;
    }

    const room = await this.chatRoomService.getOrCreateGeneralRoom();
    const member = await this.memberService.getMember(user.user_id);

    if (member?.is_banned) {
      client.emit('error', {
        message: 'Tài khoản của bạn đã bị cấm tham gia cộng đồng',
      });
      client.disconnect();
      return;
    }

    if (member?.muted_until && new Date(member.muted_until) > new Date()) {
      client.emit('error', {
        message: 'Bạn đang bị cấm phát ngôn trong phòng chat',
        muted_until: member.muted_until,
      });
      return;
    }

    const isPrivileged = user.role === 'ADMIN' || user.role === 'MODERATOR';

    if (!room.is_chat_enabled && !isPrivileged) {
      client.emit('error', {
        message: 'Phòng chat hiện đang tạm thời bị khóa bởi quản trị viên',
      });
      return;
    }

    if (!isPrivileged && room.slow_mode_seconds > 0) {
      const slowKey = `slow_mode:general-lounge:${user.user_id}`;
      const isThrottled = await this.redisService.get<string>(slowKey);
      if (isThrottled) {
        client.emit('error', {
          message: `Chế độ nhắn chậm đang bật. Vui lòng đợi ${room.slow_mode_seconds} giây giữa các tin nhắn.`,
        });
        return;
      }
      await this.redisService.set(slowKey, '1', room.slow_mode_seconds);
    }

    const hasContent = Boolean(payload?.content && payload.content.trim());
    const hasAttachments = Boolean(
      payload?.attachments && payload.attachments.length > 0,
    );
    if (!hasContent && !hasAttachments) {
      client.emit('error', {
        message: 'Nội dung hoặc tệp đính kèm không được để trống',
      });
      return;
    }

    const senderContext: ChatSenderContext = {
      user_id: user.user_id,
      sender_name: member?.user_name || user.user_name,
      sender_avatar: member ? member.user_avatar : user.user_avatar,
      sender_role: user.role,
      sender_badge: user.badge,
    };

    const savedMessage = await this.chatMessageService.createMessage(
      'general-lounge',
      senderContext,
      payload,
    );

    this.logger.log(
      `[Socket] Message sent by ${user.user_name} (${user.user_id}): "${
        payload?.content?.substring(0, 30) || 'Attachment'
      }"`,
    );

    this.server.to('general-lounge').emit('message:new', savedMessage);
  }

  @SubscribeMessage('profile:refresh')
  async handleProfileRefresh(@ConnectedSocket() client: Socket) {
    if (!client.data?.user && client.data?.authPromise)
      await client.data.authPromise;
    const user = client.data.user as SocketUserContext | undefined;
    if (!user || !client.connected) return;
    // Refresh only this authenticated user's display profile; never accept
    // an arbitrary sender ID, avatar or role from the socket payload.
    if (client.data.profileRefreshing) {
      client.data.profileRefreshPending = true;
      return;
    }
    client.data.profileRefreshing = true;
    try {
      const member = await this.memberService.refreshDisplayProfile(
        user.user_id,
      );
      if (!member) return;
      user.user_name = member.user_name;
      user.user_avatar = member.user_avatar || '';
      this.server.to('general-lounge').emit('member:profile_updated', {
        user_id: user.user_id,
        user_name: member.user_name,
        user_avatar: member.user_avatar || '',
      });
    } catch (error) {
      this.logger.warn(
        `Cannot refresh chat display profile: ${(error as Error)?.message}`,
      );
    } finally {
      client.data.profileRefreshing = false;
      if (client.data.profileRefreshPending) {
        client.data.profileRefreshPending = false;
        void this.handleProfileRefresh(client);
      }
    }
  }

  @SubscribeMessage('delete_message')
  async handleDeleteMessage(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { message_id: string },
  ) {
    const user = client.data?.user as SocketUserContext | undefined;
    if (!user || !data?.message_id) return;

    const member = await this.memberService.getMember(user.user_id);
    const canDelete =
      user.role === 'ADMIN' ||
      (user.role === 'MODERATOR' &&
        member?.moderator_permissions?.can_delete_messages);

    try {
      const deleted = await this.chatMessageService.deleteMessage(
        data.message_id,
        user.user_id,
        Boolean(canDelete),
      );
      this.server.to('general-lounge').emit('message:deleted', {
        message_id: deleted._id,
        deleted_by: user.user_id,
      });
      await this.unpinIfDeleted(data.message_id);
    } catch (err: unknown) {
      client.emit('error', { message: (err as Error).message });
    }
  }

  @SubscribeMessage('pin_message')
  async handlePinMessage(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { message_id: string },
  ) {
    const user = client.data?.user as SocketUserContext | undefined;
    if (!user || !data?.message_id) return;

    const member = await this.memberService.getMember(user.user_id);
    const canPin =
      user.role === 'ADMIN' ||
      (user.role === 'MODERATOR' &&
        member?.moderator_permissions?.can_pin_messages);

    if (!canPin) {
      client.emit('error', { message: 'Bạn không có quyền ghim tin nhắn' });
      return;
    }

    try {
      const updated = await this.chatMessageService.setPinnedStatus(
        data.message_id,
        true,
      );
      const room = await this.chatRoomService.pinMessage(data.message_id);
      const pinnedIds = this.chatRoomService.pinnedIdsOf(room);
      await this.chatMessageService.syncPinnedFlags(
        'general-lounge',
        pinnedIds,
      );
      this.server.to('general-lounge').emit('message:pinned', {
        message_id: data.message_id,
        pinned_message_ids: pinnedIds,
        message: JSON.parse(JSON.stringify(updated)),
      });
    } catch (err: unknown) {
      client.emit('error', { message: (err as Error).message });
    }
  }

  @SubscribeMessage('unpin_message')
  async handleUnpinMessage(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { message_id: string },
  ) {
    const user = client.data?.user as SocketUserContext | undefined;
    if (!user || !data?.message_id) return;

    const member = await this.memberService.getMember(user.user_id);
    const canPin =
      user.role === 'ADMIN' ||
      (user.role === 'MODERATOR' &&
        member?.moderator_permissions?.can_pin_messages);

    if (!canPin) {
      client.emit('error', { message: 'Bạn không có quyền bỏ ghim tin nhắn' });
      return;
    }

    try {
      const updated = await this.chatMessageService.setPinnedStatus(
        data.message_id,
        false,
      );
      const room = await this.chatRoomService.unpinMessage(data.message_id);
      this.server.to('general-lounge').emit('message:unpinned', {
        message_id: data.message_id,
        pinned_message_ids: this.chatRoomService.pinnedIdsOf(room),
        message: JSON.parse(JSON.stringify(updated)),
      });
    } catch (err: unknown) {
      client.emit('error', { message: (err as Error).message });
    }
  }

  @SubscribeMessage('react_message')
  async handleReactMessage(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    data: { message_id: string; emoji: string; action?: 'add' | 'remove' },
  ) {
    const user = client.data?.user as SocketUserContext | undefined;
    if (!user || !data?.message_id || !data?.emoji) return;

    try {
      const reactions = await this.chatMessageService.toggleReaction(
        data.message_id,
        {
          user_id: user.user_id,
          user_name: user.user_name,
          user_avatar: user.user_avatar,
        },
        data.emoji,
        data.action,
      );
      this.server.to('general-lounge').emit('message:reaction', {
        message_id: data.message_id,
        reactions,
      });
    } catch (err: unknown) {
      client.emit('error', { message: (err as Error).message });
    }
  }

  @SubscribeMessage('toggle_room_chat')
  async handleToggleRoomChat(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { is_chat_enabled: boolean },
  ) {
    const user = client.data?.user as SocketUserContext | undefined;
    if (!user) return;

    const member = await this.memberService.getMember(user.user_id);
    const canToggle =
      user.role === 'ADMIN' ||
      (user.role === 'MODERATOR' &&
        member?.moderator_permissions?.can_toggle_room_chat);

    if (!canToggle) {
      client.emit('error', {
        message: 'Bạn không có quyền bật/tắt chat phòng',
      });
      return;
    }

    const updatedRoom = await this.chatRoomService.updateRoomSettings({
      is_chat_enabled: Boolean(data.is_chat_enabled),
    });

    this.server
      .to('general-lounge')
      .emit('room:setting_updated', JSON.parse(JSON.stringify(updatedRoom)));
  }

  @SubscribeMessage('mute_member')
  async handleMuteMember(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    data: { target_user_id: string; duration_minutes: number; reason?: string },
  ) {
    const user = client.data?.user as SocketUserContext | undefined;
    if (!user || !data?.target_user_id) return;

    const member = await this.memberService.getMember(user.user_id);
    const canMute =
      user.role === 'ADMIN' ||
      (user.role === 'MODERATOR' &&
        member?.moderator_permissions?.can_mute_members);

    if (!canMute) {
      client.emit('error', {
        message: 'Bạn không có quyền cấm phát ngôn thành viên',
      });
      return;
    }

    try {
      const updated = await this.memberService.muteMember(
        data.target_user_id,
        data.duration_minutes,
        data.reason,
        user.user_id,
      );
      this.server.to('general-lounge').emit('member:muted', {
        target_user_id: data.target_user_id,
        muted_until: updated.muted_until,
      });
    } catch (err: unknown) {
      client.emit('error', { message: (err as Error).message });
    }
  }

  @SubscribeMessage('kick_member')
  async handleKickMember(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    data: {
      target_user_id: string;
      cooldown_minutes?: number;
      reason?: string;
    },
  ) {
    const user = client.data?.user as SocketUserContext | undefined;
    if (!user || !data?.target_user_id) return;

    const member = await this.memberService.getMember(user.user_id);
    const canKick =
      user.role === 'ADMIN' ||
      (user.role === 'MODERATOR' &&
        member?.moderator_permissions?.can_kick_members);

    if (!canKick) {
      client.emit('error', { message: 'Bạn không có quyền đuổi thành viên' });
      return;
    }

    try {
      const cooldown = data.cooldown_minutes || 15;
      const updated = await this.memberService.kickMember(
        data.target_user_id,
        cooldown,
        data.reason,
        user.user_id,
      );

      this.kickUserSockets(
        data.target_user_id,
        'Bạn đã bị đuổi khỏi phòng chat do vi phạm quy tắc',
        updated.kicked_cooldown_until,
      );

      this.server.to('general-lounge').emit('member:kicked_announcement', {
        target_user_id: data.target_user_id,
      });
    } catch (err: unknown) {
      client.emit('error', { message: (err as Error).message });
    }
  }

  kickUserSockets(
    targetUserId: string,
    message: string,
    kickedCooldownUntil?: Date,
  ) {
    const targetSockets = this.userSockets.get(targetUserId);
    if (targetSockets && this.server?.sockets?.sockets) {
      for (const sid of targetSockets) {
        const s = this.server.sockets.sockets.get(sid);
        if (s) {
          s.emit('member:kicked', {
            message,
            kicked_cooldown_until: kickedCooldownUntil,
          });
          s.disconnect();
        }
      }
    }
  }

  banUserSockets(targetUserId: string, message: string, reason?: string) {
    const targetSockets = this.userSockets.get(targetUserId);
    if (targetSockets && this.server?.sockets?.sockets) {
      for (const sid of targetSockets) {
        const s = this.server.sockets.sockets.get(sid);
        if (s) {
          s.emit('member:banned', {
            message,
            reason: reason || 'Vi phạm tiêu chuẩn cộng đồng',
          });
          s.disconnect();
        }
      }
    }
  }

  @SubscribeMessage('ban_member')
  async handleBanMember(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { target_user_id: string; reason: string },
  ) {
    const user = client.data?.user as SocketUserContext | undefined;
    if (!user || !data?.target_user_id || !data?.reason) return;

    const member = await this.memberService.getMember(user.user_id);
    const canBan =
      user.role === 'ADMIN' ||
      (user.role === 'MODERATOR' &&
        member?.moderator_permissions?.can_ban_members);

    if (!canBan) {
      client.emit('error', {
        message: 'Bạn không có quyền cấm vĩnh viễn thành viên',
      });
      return;
    }

    try {
      await this.memberService.banMember(
        data.target_user_id,
        data.reason,
        user.user_id,
      );

      this.banUserSockets(
        data.target_user_id,
        'Bạn đã bị cấm tham gia cộng đồng LingoSphere vĩnh viễn',
        data.reason,
      );

      this.server.to('general-lounge').emit('member:banned_announcement', {
        target_user_id: data.target_user_id,
      });
    } catch (err: unknown) {
      client.emit('error', { message: (err as Error).message });
    }
  }

  @SubscribeMessage('typing')
  handleTyping(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { is_typing: boolean },
  ) {
    const user = client.data?.user as SocketUserContext | undefined;
    if (!user) return;

    client.to('general-lounge').emit('member:typing', {
      user_id: user.user_id,
      user_name: user.user_name,
      is_typing: Boolean(data.is_typing),
    });
  }
}
