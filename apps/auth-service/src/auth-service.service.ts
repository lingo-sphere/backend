// Service điều phối chính các luồng đăng ký, đăng nhập và quản lý tài khoản người dùng.

import {
  AccountStatus,
  AuthAccount,
  AuthAccountDocument,
  AuthProvider,
  UserRole,
} from '@apps/auth-service/src/schemas/auth-account.schema';
import { AuthAuditAction } from '@apps/auth-service/src/schemas/auth-audit-log.schema';
import { Role, RoleModel } from '@apps/auth-service/src/schemas/role.schema';
import { BadRequestException, ConflictException, Injectable, NotFoundException, Optional, UnauthorizedException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import * as bcrypt from 'bcrypt';
import { Model } from 'mongoose';
import { v4 as uuidv4 } from 'uuid';

import { ChangePasswordDto } from '@apps/auth-service/src/dto/change-password.dto';
import { ForgotPasswordDto } from '@apps/auth-service/src/dto/forgot-password.dto';
import { RefreshTokenDto } from '@apps/auth-service/src/dto/refresh-token.dto';
import { RegisterDto } from '@apps/auth-service/src/dto/register.dto';
import { ResetPasswordDto } from '@apps/auth-service/src/dto/reset-password.dto';
import { ResendVerificationOtpDto, VerifyEmailOtpDto, VerifyEmailTokenDto } from '@apps/auth-service/src/dto/verify-email.dto';
import { SocialLoginDto } from '@apps/auth-service/src/dto/social-login.dto';
import { GoogleAuthService, SocialUserProfile } from '@apps/auth-service/src/services/google-auth.service';
import { TokenService } from '@apps/auth-service/src/services/token.service';
import { OtpService, PendingRegistrationData } from '@apps/auth-service/src/services/otp.service';
import { PasswordService } from '@apps/auth-service/src/services/password.service';
import { AuditService } from '@apps/auth-service/src/services/audit.service';
import { RbacService } from '@apps/auth-service/src/services/rbac.service';
import { OutboxService, RedisService, RabbitMQService, isStaffRole } from '@libs/common/src';
import { DiscoveryClientService } from '@libs/config/src';

@Injectable()
export class AuthServiceService {
  constructor(
    @InjectModel(AuthAccount.name) private authAccountModel: Model<AuthAccountDocument>,
    @InjectModel(Role.name) private roleModel: RoleModel,
    private tokenService: TokenService,
    private otpService: OtpService,
    private passwordService: PasswordService,
    private auditService: AuditService,
    private outboxService: OutboxService,
    private redisService: RedisService,
    private rabbitMQService: RabbitMQService,
    private googleAuthService: GoogleAuthService,
    private rbacService: RbacService,
    @Optional() private discoveryClientService?: DiscoveryClientService,
  ) {}

  async register(dto: RegisterDto) {
    const { email, password, full_name } = dto;
    const normalizedEmail = email.toLowerCase().trim();

    const [existing, passwordHash] = await Promise.all([
      this.authAccountModel.findOne({ email: normalizedEmail }),
      bcrypt.hash(password, 10),
    ]);

    if (existing) {
      if (existing.status === AccountStatus.DELETED) {
        throw new ConflictException('Tài khoản này đã bị xóa theo yêu cầu của chủ tài khoản. Vui lòng liên hệ bộ phận hỗ trợ nếu muốn khôi phục.');
      }
      if (existing.provider === AuthProvider.GOOGLE) {
        throw new ConflictException('Email này đã được đăng ký thông qua tài khoản Google. Vui lòng sử dụng nút "Tiếp tục với Google" để đăng nhập.');
      }
      throw new ConflictException('Email đã được đăng ký trong hệ thống');
    }

    return this.otpService.sendVerificationOtp({
      email: normalizedEmail,
      password_hash: passwordHash,
      full_name,
      role: UserRole.STUDENT,
      otp: '',
      token: '',
    });
  }

  async verifyEmailOtp(dto: VerifyEmailOtpDto, ipAddress?: string, userAgent?: string) {
    const cached = await this.otpService.validateEmailOtp(dto);
    const result = await this.completeRegistration(cached, ipAddress, userAgent);
    await this.otpService.clearPendingRegistration(cached.email, cached.token);
    return result;
  }

  async verifyEmailToken(dto: VerifyEmailTokenDto, ipAddress?: string, userAgent?: string) {
    const { email, cleanToken, cached } = await this.otpService.validateEmailToken(dto);

    const existing = await this.authAccountModel.findOne({ email });
    if (existing && existing.status === AccountStatus.ACTIVE) {
      const accountId = existing._id.toString();
      const tokens = await this.tokenService.generateTokens(accountId, existing.user_id, existing.email, existing.role);
      return {
        user: {
          user_id: existing.user_id,
          email: existing.email,
          full_name: existing.full_name,
          role: existing.role,
          status: existing.status,
        },
        ...tokens,
      };
    }

    if (!cached) {
      throw new BadRequestException('Thông tin phiên đăng ký đã hết hạn. Vui lòng thực hiện đăng ký lại.');
    }

    const result = await this.completeRegistration(cached, ipAddress, userAgent);
    await this.otpService.clearPendingRegistration(email, cleanToken);
    return result;
  }

  async resendVerificationOtp(dto: ResendVerificationOtpDto) {
    return this.otpService.resendVerificationOtp(dto);
  }

  private async completeRegistration(data: PendingRegistrationData, ipAddress?: string, userAgent?: string) {
    const { email, full_name, password_hash } = data;
    const existing = await this.authAccountModel.findOne({ email });

    if (existing) {
      if (existing.status === AccountStatus.ACTIVE) {
        const accountId = existing._id.toString();
        const tokens = await this.tokenService.generateTokens(accountId, existing.user_id, existing.email, existing.role);
        return {
          user: {
            user_id: existing.user_id,
            email: existing.email,
            full_name: existing.full_name,
            role: existing.role,
            status: existing.status,
          },
          ...tokens,
        };
      }
      throw new ConflictException('Tài khoản này đã được kích hoạt trước đó');
    }

    const userId = `usr_${uuidv4()}`;

    const account = await this.authAccountModel.create({
      user_id: userId,
      email,
      full_name,
      password_hash,
      role: data.role || UserRole.STUDENT,
      status: AccountStatus.ACTIVE,
    });

    const accountId = account._id.toString();
    const tokens = await this.tokenService.generateTokens(accountId, account.user_id, account.email, account.role);

    await Promise.all([
      this.rabbitMQService.publish('auth_session_queue', {
        event: 'SESSION_TERMINATED',
        user_id: account.user_id,
        new_session_id: tokens.session_id,
        role: account.role,
      }),
      this.auditService.logAudit(accountId, AuthAuditAction.REGISTER, ipAddress, userAgent),
      this.tokenService.saveRefreshToken(accountId, tokens.refresh_token, ipAddress),
      this.outboxService.createEvent('notification_queue', 'WELCOME_EMAIL', {
        event: 'WELCOME_EMAIL',
        user_id: account.user_id,
        email: account.email,
        full_name,
        timestamp: new Date().toISOString(),
      }),
      this.outboxService.createEvent('user_profile_queue', 'USER_REGISTERED', {
        event: 'USER_REGISTERED',
        user_id: account.user_id,
        email: account.email,
        full_name,
        timestamp: new Date().toISOString(),
      }),
    ]);

    return {
      user: {
        user_id: account.user_id,
        email: account.email,
        full_name: account.full_name,
        role: account.role,
        status: account.status,
      },
      ...tokens,
    };
  }

  async validateUser(email: string, password: string): Promise<AuthAccountDocument | null> {
    const account = await this.authAccountModel.findOne({ email: email.toLowerCase(), provider: 'LOCAL' });
    if (!account) {
      return null;
    }

    const isMatch = await bcrypt.compare(password, account.password_hash);
    if (!isMatch) {
      return null;
    }

    if (account.status === AccountStatus.DELETED) {
      throw new UnauthorizedException('Tài khoản này đã bị xóa theo yêu cầu của chủ tài khoản. Vui lòng liên hệ bộ phận hỗ trợ nếu muốn khôi phục.');
    }
    if (account.status === AccountStatus.BLOCKED) {
      throw new UnauthorizedException('Tài khoản của bạn đã bị tạm khóa. Vui lòng liên hệ Quản trị viên.');
    }

    return account;
  }

  async login(user: AuthAccountDocument | { _id: string }, ipAddress?: string, userAgent?: string) {
    const { _id } = user;
    const account = await this.authAccountModel.findById(_id);
    if (!account || account.status !== AccountStatus.ACTIVE) {
      throw new UnauthorizedException('Account is blocked or invalid');
    }

    account.last_login_at = new Date();
    if (ipAddress) account.last_login_ip = ipAddress;

    let roleId = account.role_id;
    if (!roleId) {
      const foundRole = await this.roleModel.findOne({ name: account.role });
      if (foundRole) {
        roleId = String(foundRole._id);
        account.role_id = roleId;
      }
    }

    await this.tokenService.revokeAccountTokens(account._id.toString());

    const tokens = await this.tokenService.generateTokens(
      account._id.toString(),
      account.user_id,
      account.email,
      account.role,
      roleId,
    );

    await Promise.all([
      account.save(),
      this.rabbitMQService.publish('auth_session_queue', {
        event: 'SESSION_TERMINATED',
        user_id: account.user_id,
        new_session_id: tokens.session_id,
        role: account.role,
      }),
      this.auditService.logAudit(account._id.toString(), AuthAuditAction.LOGIN_SUCCESS, ipAddress, userAgent),
      this.tokenService.saveRefreshToken(account._id.toString(), tokens.refresh_token, ipAddress),
    ]);

    const permissions = await this.rbacService.getRolePermissions(roleId || account.role);

    return {
      user: {
        user_id: account.user_id,
        email: account.email,
        role: account.role,
        role_id: roleId,
        permissions: permissions || [],
      },
      ...tokens,
    };
  }

  async socialLogin(dto: SocialLoginDto, ipAddress?: string, userAgent?: string) {
    const { provider, token } = dto;
    let profile: SocialUserProfile;

    if (provider === AuthProvider.GOOGLE) {
      profile = await this.googleAuthService.verify(token);
    } else {
      throw new BadRequestException('Hệ thống hiện tại chỉ hỗ trợ đăng nhập qua GOOGLE');
    }

    return this.handleSocialUser(profile, provider, ipAddress, userAgent);
  }

  private async handleSocialUser(
    profile: SocialUserProfile,
    provider: AuthProvider,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const { email, fullName, avatarUrl, providerId } = profile;
    let account = await this.authAccountModel.findOne({ email });

    if (account) {
      if (account.status === AccountStatus.DELETED) {
        throw new UnauthorizedException('Tài khoản này đã bị xóa theo yêu cầu của chủ tài khoản. Vui lòng liên hệ bộ phận hỗ trợ nếu muốn khôi phục.');
      }
      if (account.status === AccountStatus.BLOCKED) {
        throw new UnauthorizedException('Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.');
      }

      if (account.provider === AuthProvider.LOCAL) {
        throw new ConflictException('Email này đã được đăng ký bằng Mật khẩu thông thường. Vui lòng đăng nhập bằng Email và Mật khẩu.');
      }

      if (account.provider !== provider) {
        throw new ConflictException(`Email này đã được đăng ký bằng ${account.provider}. Vui lòng đăng nhập đúng phương thức.`);
      }

      if (!account.provider_id) {
        account.provider_id = providerId;
        account.provider = provider;
      }
      account.last_login_at = new Date();
      if (ipAddress) account.last_login_ip = ipAddress;
      await account.save();
    } else {
      const userId = `usr_${uuidv4()}`;
      account = await this.authAccountModel.create({
        user_id: userId,
        email,
        full_name: fullName,
        provider,
        provider_id: providerId,
        role: 'STUDENT',
        status: AccountStatus.ACTIVE,
        last_login_at: new Date(),
        last_login_ip: ipAddress,
      });

      await Promise.all([
        this.auditService.logAudit(account._id.toString(), AuthAuditAction.REGISTER, ipAddress, userAgent),
        this.outboxService.createEvent('user_profile_queue', 'USER_PROFILE_CREATE', {
          event: 'USER_PROFILE_CREATE',
          user_id: account.user_id,
          email: account.email,
          full_name: fullName,
          avatar_url: avatarUrl,
        }),
        this.outboxService.createEvent('notification_queue', 'WELCOME_EMAIL', {
          event: 'WELCOME_EMAIL',
          user_id: account.user_id,
          email: account.email,
          full_name: fullName,
          timestamp: new Date().toISOString(),
        }),
      ]);
    }

    let roleId = account.role_id;
    if (!roleId) {
      const foundRole = await this.roleModel.findOne({ name: account.role });
      if (foundRole) {
        roleId = String(foundRole._id);
        account.role_id = roleId;
        await account.save();
      }
    }

    await this.tokenService.revokeAccountTokens(account._id.toString());

    const tokens = await this.tokenService.generateTokens(
      account._id.toString(),
      account.user_id,
      account.email,
      account.role,
      roleId,
    );

    await Promise.all([
      this.rabbitMQService.publish('auth_session_queue', {
        event: 'SESSION_TERMINATED',
        user_id: account.user_id,
        new_session_id: tokens.session_id,
        role: account.role,
      }),
      this.auditService.logAudit(account._id.toString(), AuthAuditAction.LOGIN_SUCCESS, ipAddress, userAgent),
      this.tokenService.saveRefreshToken(account._id.toString(), tokens.refresh_token, ipAddress),
    ]);

    return {
      user: {
        user_id: account.user_id,
        email: account.email,
        role: account.role,
        role_id: roleId,
        full_name: account.full_name,
      },
      ...tokens,
    };
  }

  async refreshToken(dto: RefreshTokenDto, ipAddress?: string) {
    return this.tokenService.refreshToken(dto, ipAddress);
  }

  async deleteAccount(userId: string) {
    const account = await this.authAccountModel.findOne({ user_id: userId });
    if (!account) {
      throw new NotFoundException('Tài khoản không tồn tại');
    }
    // Xóa mềm: giữ nguyên toàn bộ dữ liệu học tập, chỉ vô hiệu hóa đăng nhập để Quản trị viên khôi phục được
    account.status = AccountStatus.DELETED;
    account.deleted_at = new Date();
    await account.save();
    await Promise.all([
      this.tokenService.revokeAccountTokens(account._id.toString()).catch(() => null),
      this.redisService.del(`user:premium:${userId}`).catch(() => null),
      this.redisService.del(`active_session:${userId}:admin`).catch(() => null),
      this.redisService.del(`active_session:${userId}:client`).catch(() => null),
      this.redisService.del(`active_session:${userId}`).catch(() => null),
      this.syncProfileStatus(account),
      this.rabbitMQService
        .publish('auth_session_queue', {
          event: 'SESSION_TERMINATED',
          reason: 'ACCOUNT_BLOCKED',
          user_id: userId,
          new_session_id: `account_blocked_${Date.now()}`,
          message: 'Tài khoản của bạn đã được xóa. Bạn đã bị đăng xuất.',
        })
        .catch(() => null),
    ]);
    return { success: true, message: 'Tài khoản của bạn đã được xóa thành công' };
  }

  /** Đồng bộ trạng thái tài khoản sang hồ sơ user-service để trang quản trị hiển thị đúng. */
  private async syncProfileStatus(account: AuthAccountDocument) {
    const profilePayload = {
      user_id: account.user_id,
      email: account.email,
      full_name: account.full_name || account.email,
      role: account.role,
      status: account.status,
    };
    if (this.discoveryClientService) {
      try {
        const synced = await this.discoveryClientService.callService(
          'user-service',
          `/users/profile/${encodeURIComponent(account.user_id)}`,
          { method: 'POST', body: profilePayload, timeout: 3000 },
        );
        if (synced) return;
      } catch {
        // rơi xuống outbox bên dưới
      }
    }
    await this.outboxService
      .createEvent('user_profile_queue', 'USER_ROLE_UPDATED', {
        event: 'USER_ROLE_UPDATED',
        event_id: `account_status:${account.user_id}:${uuidv4()}`,
        ...profilePayload,
        timestamp: new Date().toISOString(),
      })
      .catch(() => null);
  }

  async logout(dto: RefreshTokenDto, ipAddress?: string, userAgent?: string) {
    return this.tokenService.logout(dto, ipAddress, userAgent);
  }

  async changePassword(userId: string, dto: ChangePasswordDto, ipAddress?: string) {
    return this.passwordService.changePassword(userId, dto, ipAddress);
  }

  async forgotPassword(dto: ForgotPasswordDto, ipAddress?: string, userAgent?: string) {
    return this.passwordService.forgotPassword(dto, ipAddress, userAgent);
  }

  async resetPassword(dto: ResetPasswordDto, ipAddress?: string, userAgent?: string) {
    return this.passwordService.resetPassword(dto, ipAddress, userAgent);
  }

  async getIdentity(userId: string) {
    const account = await this.authAccountModel.findOne({ user_id: userId })
      .select('_id user_id email role role_id status').exec();
    if (!account) {
      throw new UnauthorizedException('Tài khoản không còn hoạt động');
    }
    if (account.status === AccountStatus.DELETED) {
      throw new UnauthorizedException('Tài khoản của bạn đã được xóa. Bạn đã bị đăng xuất.');
    }
    if (account.status === AccountStatus.BLOCKED) {
      throw new UnauthorizedException('Tài khoản của bạn đã bị tạm khóa bởi Quản trị viên. Bạn đã bị đăng xuất.');
    }
    if (account.status !== AccountStatus.ACTIVE) {
      throw new UnauthorizedException('Tài khoản không còn hoạt động');
    }
    return {
      _id: String(account._id),
      user_id: account.user_id,
      email: account.email,
      role: account.role,
      role_id: account.role_id,
    };
  }

  async getMe(userId: string) {
    const account = await this.authAccountModel.findOne({ user_id: userId }).select('-password_hash');
    if (!account) {
      throw new UnauthorizedException('User not found');
    }
    const [permissions, isPremiumCached] = await Promise.all([
      this.rbacService.getRolePermissions(account.role_id || account.role),
      this.redisService.get(`user:premium:${userId}`).catch(() => null),
    ]);
    let isPremium = false;
    if (isPremiumCached) {
      if (typeof isPremiumCached === 'object' && isPremiumCached !== null) {
        const obj = isPremiumCached as Record<string, unknown>;
        isPremium = Boolean(obj.is_premium || obj.tier === 'PREMIUM');
      } else if (typeof isPremiumCached === 'string') {
        try {
          const parsed = JSON.parse(isPremiumCached);
          isPremium = Boolean(parsed?.is_premium || parsed?.tier === 'PREMIUM');
        } catch {
          isPremium = isPremiumCached === 'true' || isPremiumCached === '1';
        }
      } else if (isPremiumCached === true) {
        isPremium = true;
      }
    }
    return {
      ...account.toObject(),
      is_premium: isPremium,
      permissions: permissions || [],
    };
  }

  async createAdminUser(dto: { email: string; password?: string; full_name: string; role?: string; status?: string }) {
    const { email, password, full_name, role, status } = dto;
    const normalizedEmail = email.toLowerCase().trim();

    const existing = await this.authAccountModel.findOne({ email: normalizedEmail });
    if (existing) {
      throw new ConflictException('Email này đã tồn tại trong hệ thống');
    }

    const rawPassword = password && password.trim().length >= 6 ? password : 'Password@123';
    const passwordHash = await bcrypt.hash(rawPassword, 10);
    const userId = `usr_${uuidv4()}`;
    const targetRoleName = (role || 'ADMIN').trim().toUpperCase();
    const matchedRole = await this.roleModel.findOne({ name: targetRoleName }).exec();
    if (!matchedRole || matchedRole.is_active === false || matchedRole.isDeleted === true) {
      throw new BadRequestException(`Vai trò [${targetRoleName}] không tồn tại hoặc đã bị vô hiệu hóa`);
    }

    const account = await this.authAccountModel.create({
      user_id: userId,
      email: normalizedEmail,
      full_name,
      password_hash: passwordHash,
      provider: AuthProvider.LOCAL,
      role: matchedRole.name,
      role_id: String(matchedRole._id),
      status: status || AccountStatus.ACTIVE,
    });

    await this.outboxService.createEvent('user_profile_queue', 'USER_REGISTERED', {
      event: 'USER_REGISTERED',
      user_id: account.user_id,
      email: account.email,
      full_name: account.full_name || full_name,
      role: account.role,
      status: account.status,
      timestamp: new Date().toISOString(),
    });

    return {
      user_id: account.user_id,
      email: account.email,
      full_name: account.full_name,
      role: account.role,
      role_id: account.role_id,
      status: account.status,
    };
  }

  async updateAdminUser(userId: string, dto: { email?: string; password?: string; full_name?: string; role?: string; status?: string }) {
    const account = await this.authAccountModel.findOne({ user_id: userId });
    if (!account) {
      throw new NotFoundException('Không tìm thấy tài khoản người dùng');
    }

    const previousRole = String(account.role || '').toUpperCase();
    const previousStatus = account.status;

    if (dto.email && dto.email.toLowerCase().trim() !== account.email) {
      const emailTaken = await this.authAccountModel.findOne({ email: dto.email.toLowerCase().trim() });
      if (emailTaken) {
        throw new ConflictException('Email này đã thuộc về tài khoản khác');
      }
      account.email = dto.email.toLowerCase().trim();
    }

    if (dto.full_name) account.full_name = dto.full_name;
    if (dto.role) {
      const nextRoleName = dto.role.trim().toUpperCase();
      const matchedRole = await this.roleModel.findOne({ name: nextRoleName }).exec();
      if (!matchedRole || matchedRole.is_active === false || matchedRole.isDeleted === true) {
        throw new BadRequestException(`Vai trò [${nextRoleName}] không tồn tại hoặc đã bị vô hiệu hóa`);
      }
      if (previousRole === UserRole.ADMIN && matchedRole.name !== UserRole.ADMIN) {
        const otherActiveAdmins = await this.authAccountModel.countDocuments({
          user_id: { $ne: userId },
          role: UserRole.ADMIN,
          status: AccountStatus.ACTIVE,
        });
        if (otherActiveAdmins === 0) {
          throw new BadRequestException('Không thể hạ quyền tài khoản Quản trị viên (ADMIN) hoạt động duy nhất của hệ thống');
        }
      }
      account.role = matchedRole.name;
      account.role_id = String(matchedRole._id);
    }
    if (dto.status) {
      const normalizedStatus = String(dto.status).trim().toUpperCase();
      const nextStatus =
        normalizedStatus === AccountStatus.ACTIVE
          ? AccountStatus.ACTIVE
          : normalizedStatus === AccountStatus.DELETED
            ? AccountStatus.DELETED
            : AccountStatus.BLOCKED;
      if (account.role === UserRole.ADMIN && nextStatus !== AccountStatus.ACTIVE) {
        const otherActiveAdmins = await this.authAccountModel.countDocuments({
          user_id: { $ne: userId },
          role: UserRole.ADMIN,
          status: AccountStatus.ACTIVE,
        });
        if (otherActiveAdmins === 0) {
          throw new BadRequestException('Không thể khóa tài khoản Quản trị viên (ADMIN) hoạt động duy nhất của hệ thống');
        }
      }
      account.status = nextStatus;
      // Khôi phục tài khoản đã xóa: bỏ dấu thời gian xóa
      if (nextStatus === AccountStatus.ACTIVE) account.deleted_at = null;
      else if (nextStatus === AccountStatus.DELETED && !account.deleted_at) account.deleted_at = new Date();
    }
    if (dto.password && dto.password.trim().length >= 6) {
      account.password_hash = await bcrypt.hash(dto.password, 10);
    }

    await account.save();

    const roleChanged = previousRole !== String(account.role || '').toUpperCase();
    const isBlockedNow = account.status !== AccountStatus.ACTIVE;
    const becameBlocked = previousStatus === AccountStatus.ACTIVE && isBlockedNow;
    const lostStaffAccess = isStaffRole(previousRole) && !isStaffRole(account.role);

    const profilePayload = {
      user_id: account.user_id,
      email: account.email,
      full_name: account.full_name || account.email,
      role: account.role,
      status: account.status,
    };

    let syncedProfileDirectly = false;
    if (this.discoveryClientService) {
      try {
        const synced = await this.discoveryClientService.callService(
          'user-service',
          `/users/profile/${encodeURIComponent(account.user_id)}`,
          { method: 'POST', body: profilePayload, timeout: 3000 },
        );
        syncedProfileDirectly = Boolean(synced);
      } catch {
        syncedProfileDirectly = false;
      }
    }

    await Promise.all([
      !syncedProfileDirectly
        ? this.outboxService
            .createEvent('user_profile_queue', 'USER_ROLE_UPDATED', {
              event: 'USER_ROLE_UPDATED',
              event_id: `admin_user_update:${account.user_id}:${uuidv4()}`,
              ...profilePayload,
              timestamp: new Date().toISOString(),
            })
            .catch(() => null)
        : Promise.resolve(),
      roleChanged || isBlockedNow
        ? this.tokenService.revokeAccountTokens(String(account._id)).catch(() => null)
        : Promise.resolve(),
      lostStaffAccess || isBlockedNow || becameBlocked
        ? Promise.all([
            this.redisService.del(`active_session:${userId}:admin`),
            this.redisService.del(`active_session:${userId}:client`),
            this.redisService.del(`active_session:${userId}`),
            this.rabbitMQService
              .publish('auth_session_queue', {
                event: 'SESSION_TERMINATED',
                reason: isBlockedNow ? 'ACCOUNT_BLOCKED' : 'OTHER_DEVICE',
                user_id: userId,
                new_session_id: isBlockedNow ? `account_blocked_${Date.now()}` : `account_updated_${Date.now()}`,
                role: isBlockedNow ? undefined : previousRole,
                message: isBlockedNow
                  ? 'Tài khoản của bạn đã bị tạm khóa bởi Quản trị viên. Bạn đã bị đăng xuất.'
                  : undefined,
              })
              .catch(() => null),
          ])
        : Promise.resolve(),
    ]);

    return {
      user_id: account.user_id,
      email: account.email,
      full_name: account.full_name,
      role: account.role,
      role_id: account.role_id,
      status: account.status,
    };
  }


}
