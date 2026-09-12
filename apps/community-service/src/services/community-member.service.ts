// Service quản lý điều kiện tham gia, vai trò, kiểm duyệt vi phạm và phân quyền phó nhóm.
import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { CommunityMember, CommunityMemberModel } from '@apps/community-service/src/schemas/community-member.schema';
import { SetModeratorDto } from '@apps/community-service/src/dto/manage-moderator.dto';
import { DiscoveryClientService } from '@libs/config/src';

export interface EligibilityResult {
  is_eligible: boolean;
  role?: string;
  badge?: string;
  level?: number;
  status?: string;
  banned_reason?: string;
  banned_at?: Date;
  kicked_cooldown_until?: Date;
  muted_until?: Date;
  member?: CommunityMember;
}

@Injectable()
export class CommunityMemberService {
  constructor(
    @InjectModel(CommunityMember.name) private readonly communityMemberModel: CommunityMemberModel,
    private readonly httpService: HttpService,
    private readonly discoveryClientService: DiscoveryClientService,
  ) {}

  async fetchUserGamificationLevel(userId: string): Promise<number> {
    try {
      let userHost = '127.0.0.1';
      let userPort = 3001;

      const discovered = await this.discoveryClientService.resolveService('user-service');
      if (discovered?.host && discovered?.port) {
        userHost = discovered.host === '0.0.0.0' ? '127.0.0.1' : discovered.host;
        userPort = discovered.port;
      }

      const res = await firstValueFrom(
        this.httpService.get<{ level?: number }>(`http://${userHost}:${userPort}/users/gamification/${userId}`, {
          timeout: 4000,
        }),
      );

      if (res?.data?.level && typeof res.data.level === 'number') {
        return res.data.level;
      }
      return 1;
    } catch {
      return 1;
    }
  }

  async fetchUserProfile(userId: string): Promise<{ role?: string; full_name?: string; avatar_url?: string } | null> {
    try {
      let userHost = '127.0.0.1';
      let userPort = 3001;

      const discovered = await this.discoveryClientService.resolveService('user-service');
      if (discovered?.host && discovered?.port) {
        userHost = discovered.host === '0.0.0.0' ? '127.0.0.1' : discovered.host;
        userPort = discovered.port;
      }

      const res = await firstValueFrom(
        this.httpService.get<{ profile?: { role?: string; full_name?: string; avatar_url?: string } }>(
          `http://${userHost}:${userPort}/users/profile/${userId}`,
          {
            timeout: 4000,
          },
        ),
      );

      return res?.data?.profile || null;
    } catch {
      return null;
    }
  }

  async checkEligibility(
    userId: string,
    userRole?: string,
    userName: string = 'Học viên',
    userAvatar?: string,
  ): Promise<EligibilityResult> {
    if (!userId || userId === 'guest_user') {
      return { is_eligible: false, status: 'UNAUTHORIZED' };
    }

    const userLevel = await this.fetchUserGamificationLevel(userId);
    const existingMember = await this.communityMemberModel.findOne({ user_id: userId }).exec();

    if (existingMember) {
      if (existingMember.level !== userLevel) {
        existingMember.level = userLevel;
        await existingMember.save();
      }

      if (existingMember.is_banned) {
        return {
          is_eligible: false,
          status: 'BANNED',
          banned_reason: existingMember.banned_reason,
          banned_at: existingMember.banned_at,
          member: existingMember,
        };
      }

      if (existingMember.kicked_cooldown_until && new Date(existingMember.kicked_cooldown_until) > new Date()) {
        return {
          is_eligible: false,
          status: 'KICKED',
          kicked_cooldown_until: existingMember.kicked_cooldown_until,
          member: existingMember,
        };
      }

      return {
        is_eligible: true,
        role: existingMember.role,
        badge: existingMember.badge,
        level: userLevel,
        muted_until: existingMember.muted_until,
        member: existingMember,
      };
    }

    const normalizedRole = (userRole || '').toUpperCase();
    const isAdmin = normalizedRole === 'ADMIN' || normalizedRole === 'INSTRUCTOR';

    const newMember = await this.communityMemberModel.create({
      user_id: userId,
      user_name: userName,
      user_avatar: userAvatar,
      role: isAdmin ? 'ADMIN' : 'MEMBER',
      badge: isAdmin ? 'ADMIN' : 'LEARNER',
      level: userLevel,
      qualification_type: 'REGISTERED',
      moderator_permissions: isAdmin
        ? {
            can_delete_messages: true,
            can_mute_members: true,
            can_kick_members: true,
            can_ban_members: true,
            can_toggle_room_chat: true,
            can_pin_messages: true,
          }
        : {
            can_delete_messages: false,
            can_mute_members: false,
            can_kick_members: false,
            can_ban_members: false,
            can_toggle_room_chat: false,
            can_pin_messages: false,
          },
    });

    return {
      is_eligible: true,
      role: newMember.role,
      badge: newMember.badge,
      level: userLevel,
      member: newMember,
    };
  }

  async getMember(userId: string): Promise<CommunityMember | null> {
    return this.communityMemberModel.findOne({ user_id: userId }).exec();
  }

  async setModerator(dto: SetModeratorDto): Promise<CommunityMember> {
    const userProfile = await this.fetchUserProfile(dto.user_id);
    if (userProfile) {
      const role = (userProfile.role || '').toUpperCase();
      const isAllowedRole = role === 'ADMIN' || role === 'SUPER_ADMIN' || role === 'INSTRUCTOR' || role === 'TEACHER';
      if (!isAllowedRole) {
        throw new BadRequestException('Chỉ có thể bổ nhiệm tài khoản Quản trị viên hoặc Giáo viên làm phó nhóm');
      }
    }

    let member = await this.communityMemberModel.findOne({ user_id: dto.user_id }).exec();
    if (!member) {
      const userLevel = await this.fetchUserGamificationLevel(dto.user_id);
      member = await this.communityMemberModel.create({
        user_id: dto.user_id,
        user_name: userProfile?.full_name || 'Phó nhóm',
        user_avatar: userProfile?.avatar_url,
        role: 'MODERATOR',
        badge: 'MODERATOR',
        level: userLevel,
        qualification_type: 'REGISTERED',
        moderator_permissions: {
          can_delete_messages: Boolean(dto.permissions.can_delete_messages),
          can_mute_members: Boolean(dto.permissions.can_mute_members),
          can_kick_members: Boolean(dto.permissions.can_kick_members),
          can_ban_members: Boolean(dto.permissions.can_ban_members),
          can_toggle_room_chat: Boolean(dto.permissions.can_toggle_room_chat),
          can_pin_messages: Boolean(dto.permissions.can_pin_messages),
        },
      });
      return member;
    }

    member.role = 'MODERATOR';
    member.badge = 'MODERATOR';
    if (userProfile?.full_name) member.user_name = userProfile.full_name;
    if (userProfile?.avatar_url) member.user_avatar = userProfile.avatar_url;
    member.moderator_permissions = {
      can_delete_messages: Boolean(dto.permissions.can_delete_messages),
      can_mute_members: Boolean(dto.permissions.can_mute_members),
      can_kick_members: Boolean(dto.permissions.can_kick_members),
      can_ban_members: Boolean(dto.permissions.can_ban_members),
      can_toggle_room_chat: Boolean(dto.permissions.can_toggle_room_chat),
      can_pin_messages: Boolean(dto.permissions.can_pin_messages),
    };

    await member.save();
    return member;
  }

  async removeModerator(userId: string): Promise<CommunityMember> {
    const member = await this.communityMemberModel.findOne({ user_id: userId }).exec();
    if (!member) {
      throw new NotFoundException('Không tìm thấy thành viên');
    }

    const userProfile = await this.fetchUserProfile(userId);
    const role = (userProfile?.role || '').toUpperCase();
    const isAdmin = role === 'ADMIN' || role === 'SUPER_ADMIN' || role === 'INSTRUCTOR' || role === 'TEACHER';

    member.role = isAdmin ? 'ADMIN' : 'MEMBER';
    member.badge = isAdmin ? 'ADMIN' : 'LEARNER';
    member.moderator_permissions = {
      can_delete_messages: isAdmin,
      can_mute_members: isAdmin,
      can_kick_members: isAdmin,
      can_ban_members: isAdmin,
      can_toggle_room_chat: isAdmin,
      can_pin_messages: isAdmin,
    };

    await member.save();
    return member;
  }

  async getAllModerators(): Promise<CommunityMember[]> {
    return this.communityMemberModel.find({ role: 'MODERATOR' }).sort({ updated_at: -1 }).exec();
  }

  async muteMember(
    targetUserId: string,
    durationMinutes: number,
    reason?: string,
    actorId?: string,
    userName?: string,
    userAvatar?: string,
  ): Promise<CommunityMember> {
    let target = await this.communityMemberModel.findOne({ user_id: targetUserId }).exec();
    if (!target) {
      const userLevel = await this.fetchUserGamificationLevel(targetUserId);
      target = await this.communityMemberModel.create({
        user_id: targetUserId,
        user_name: userName || 'Học viên',
        user_avatar: userAvatar,
        role: 'MEMBER',
        badge: 'LEARNER',
        level: userLevel,
        qualification_type: 'REGISTERED',
      });
    }

    if (target.role === 'ADMIN' || target.role === 'MODERATOR') {
      throw new ForbiddenException('Không thể cấm phát ngôn Quản trị viên hoặc Phó nhóm');
    }

    target.muted_until = new Date(Date.now() + durationMinutes * 60 * 1000);
    if (reason) {
      target.banned_reason = reason;
    }
    if (actorId) {
      target.banned_by = actorId;
    }
    if (userName && target.user_name === 'Học viên') {
      target.user_name = userName;
    }
    if (userAvatar && !target.user_avatar) {
      target.user_avatar = userAvatar;
    }
    await target.save();
    return target;
  }

  async unmuteMember(targetUserId: string): Promise<CommunityMember> {
    const target = await this.communityMemberModel.findOne({ user_id: targetUserId }).exec();
    if (!target) {
      throw new NotFoundException('Không tìm thấy thành viên');
    }
    target.muted_until = undefined;
    await target.save();
    return target;
  }

  async kickMember(
    targetUserId: string,
    cooldownMinutes: number = 15,
    reason?: string,
    actorId?: string,
    userName?: string,
    userAvatar?: string,
  ): Promise<CommunityMember> {
    let target = await this.communityMemberModel.findOne({ user_id: targetUserId }).exec();
    if (!target) {
      const userLevel = await this.fetchUserGamificationLevel(targetUserId);
      target = await this.communityMemberModel.create({
        user_id: targetUserId,
        user_name: userName || 'Học viên',
        user_avatar: userAvatar,
        role: 'MEMBER',
        badge: 'LEARNER',
        level: userLevel,
        qualification_type: 'REGISTERED',
      });
    }

    if (target.role === 'ADMIN' || target.role === 'MODERATOR') {
      throw new ForbiddenException('Không thể đuổi Quản trị viên hoặc Phó nhóm ra khỏi phòng');
    }

    target.kicked_cooldown_until = new Date(Date.now() + cooldownMinutes * 60 * 1000);
    if (reason) {
      target.banned_reason = reason;
    }
    if (actorId) {
      target.banned_by = actorId;
    }
    if (userName && target.user_name === 'Học viên') {
      target.user_name = userName;
    }
    if (userAvatar && !target.user_avatar) {
      target.user_avatar = userAvatar;
    }
    await target.save();
    return target;
  }

  async banMember(
    targetUserId: string,
    reason: string,
    actorId: string,
    userName?: string,
    userAvatar?: string,
  ): Promise<CommunityMember> {
    let target = await this.communityMemberModel.findOne({ user_id: targetUserId }).exec();
    if (!target) {
      const userLevel = await this.fetchUserGamificationLevel(targetUserId);
      target = await this.communityMemberModel.create({
        user_id: targetUserId,
        user_name: userName || 'Học viên',
        user_avatar: userAvatar,
        role: 'MEMBER',
        badge: 'LEARNER',
        level: userLevel,
        qualification_type: 'REGISTERED',
        is_banned: true,
        banned_reason: reason,
        banned_at: new Date(),
        banned_by: actorId,
      });
      return target;
    }

    if (target.role === 'ADMIN' || target.role === 'MODERATOR') {
      throw new ForbiddenException('Không thể cấm Quản trị viên hoặc Phó nhóm');
    }

    target.is_banned = true;
    target.banned_reason = reason;
    target.banned_at = new Date();
    target.banned_by = actorId;
    if (userName && target.user_name === 'Học viên') {
      target.user_name = userName;
    }
    if (userAvatar && !target.user_avatar) {
      target.user_avatar = userAvatar;
    }
    await target.save();
    return target;
  }

  async unbanMember(targetUserId: string): Promise<CommunityMember> {
    const target = await this.communityMemberModel.findOne({ user_id: targetUserId }).exec();
    if (!target) {
      throw new NotFoundException('Không tìm thấy thành viên');
    }

    target.is_banned = false;
    target.banned_reason = undefined;
    target.banned_at = undefined;
    target.banned_by = undefined;
    target.kicked_cooldown_until = undefined;
    await target.save();
    return target;
  }

  async getBannedAndMutedMembers(): Promise<CommunityMember[]> {
    return this.communityMemberModel
      .find({
        $or: [
          { is_banned: true },
          { muted_until: { $gt: new Date() } },
          { kicked_cooldown_until: { $gt: new Date() } },
        ],
      })
      .sort({ updated_at: -1 })
      .exec();
  }
}
