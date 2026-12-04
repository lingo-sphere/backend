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
import { BadRequestException, ConflictException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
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
import { OutboxService, RedisService, RabbitMQService } from '@libs/common/src';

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
  ) {}

  async register(dto: RegisterDto) {
    const { email, password, full_name } = dto;
    const normalizedEmail = email.toLowerCase().trim();

    const [existing, passwordHash] = await Promise.all([
      this.authAccountModel.findOne({ email: normalizedEmail }),
      bcrypt.hash(password, 10),
    ]);

    if (existing) {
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
    if (!account || account.status === AccountStatus.BLOCKED) {
      return null;
    }

    const isMatch = await bcrypt.compare(password, account.password_hash);
    if (!isMatch) {
      return null;
    }

    return account;
  }

  async login(user: AuthAccountDocument | { _id: string }, ipAddress?: string, userAgent?: string) {
    const { _id } = user;
    const account = await this.authAccountModel.findById(_id);
    if (!account || account.status === AccountStatus.BLOCKED) {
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

    const permissions = await this.getRolePermissions(roleId || account.role);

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
    account.status = AccountStatus.BLOCKED;
    await account.save();
    await this.tokenService.revokeAccountTokens(account._id.toString()).catch(() => null);
    await this.redisService.del(`user:premium:${userId}`).catch(() => null);
    return { success: true, message: 'Tài khoản của bạn đã được xóa thành công' };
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
    if (!account || account.status !== AccountStatus.ACTIVE) {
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
      this.getRolePermissions(account.role_id || account.role),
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
    const targetRoleName = (role || 'ADMIN').toUpperCase();
    const matchedRole = await this.roleModel.findOne({ name: targetRoleName }).exec();

    const account = await this.authAccountModel.create({
      user_id: userId,
      email: normalizedEmail,
      full_name,
      password_hash: passwordHash,
      provider: AuthProvider.LOCAL,
      role: targetRoleName,
      ...(matchedRole ? { role_id: String(matchedRole._id) } : {}),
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
      status: account.status,
    };
  }

  async updateAdminUser(userId: string, dto: { email?: string; password?: string; full_name?: string; role?: string; status?: string }) {
    const account = await this.authAccountModel.findOne({ user_id: userId });
    if (!account) {
      throw new NotFoundException('Không tìm thấy tài khoản người dùng');
    }

    if (dto.email && dto.email.toLowerCase().trim() !== account.email) {
      const emailTaken = await this.authAccountModel.findOne({ email: dto.email.toLowerCase().trim() });
      if (emailTaken) {
        throw new ConflictException('Email này đã thuộc về tài khoản khác');
      }
      account.email = dto.email.toLowerCase().trim();
    }

    if (dto.full_name) account.full_name = dto.full_name;
    if (dto.role) {
      const nextRoleName = dto.role.toUpperCase();
      account.role = nextRoleName;
      const matchedRole = await this.roleModel.findOne({ name: nextRoleName }).exec();
      account.role_id = matchedRole ? String(matchedRole._id) : undefined;
    }
    if (dto.status) account.status = dto.status as AccountStatus;
    if (dto.password && dto.password.trim().length >= 6) {
      account.password_hash = await bcrypt.hash(dto.password, 10);
    }

    await account.save();

    return {
      user_id: account.user_id,
      email: account.email,
      full_name: account.full_name,
      role: account.role,
      status: account.status,
    };
  }

  private async getRolePermissions(roleIdOrName?: string) {
    if (!roleIdOrName) return [];
    let role = null;
    if (roleIdOrName.match(/^[0-9a-fA-F]{24}$/)) {
      role = await this.roleModel.findById(roleIdOrName).populate('permissions').exec();
    }
    if (!role) {
      role = await this.roleModel.findOne({ name: roleIdOrName.toUpperCase() }).populate('permissions').exec();
    }
    if (!role || role.is_active === false || role.isDeleted === true || !role.permissions) return [];

    interface PermissionItem {
      _id: unknown;
      method?: string;
      api_path?: string;
      module?: string;
      name?: string;
      is_active?: boolean;
      isDeleted?: boolean;
    }

    const seen = new Set<string>();
    const results: Array<{
      _id: unknown;
      method: string;
      api_path: string;
      module: string;
      name: string;
    }> = [];

    for (const p of role.permissions as PermissionItem[]) {
      if (!p || !p.api_path || p.is_active === false || p.isDeleted === true) {
        continue;
      }
      const method = (p.method || 'GET').toUpperCase();
      const key = `${method}:${p.api_path}`;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      results.push({
        _id: p._id,
        method,
        api_path: p.api_path,
        module: p.module || '',
        name: p.name || '',
      });
    }

    return results;
  }
}
