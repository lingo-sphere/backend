/**
 * @file auth-service.service.ts
 * @description Service xử lý các logic nghiệp vụ chính cho dịch vụ auth-service
 */

import {
  AccountStatus,
  AuthAccount,
  AuthAccountDocument,
  AuthProvider,
} from '@apps/auth-service/src/schemas/auth-account.schema';
import {
  AuthAuditAction,
  AuthAuditLog,
  AuthAuditLogDocument,
} from '@apps/auth-service/src/schemas/auth-audit-log.schema';
import {
  AuthRefreshToken,
  AuthRefreshTokenDocument,
} from '@apps/auth-service/src/schemas/auth-refresh-token.schema';
import { Role, RoleModel } from '@apps/auth-service/src/schemas/role.schema';
import { BadRequestException, ConflictException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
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
import { OutboxService, RedisService, RabbitMQService } from '@libs/common/src';

interface PendingRegistrationData {
  email: string;
  password_hash: string;
  full_name: string;
  role: string;
  otp: string;
  token: string;
}

@Injectable()
export class AuthServiceService {
  constructor(
    @InjectModel(AuthAccount.name) private authAccountModel: Model<AuthAccountDocument>,
    @InjectModel(AuthRefreshToken.name) private authRefreshTokenModel: Model<AuthRefreshTokenDocument>,
    @InjectModel(AuthAuditLog.name) private authAuditLogModel: Model<AuthAuditLogDocument>,
    @InjectModel(Role.name) private roleModel: RoleModel,
    private jwtService: JwtService,
    private configService: ConfigService,
    private outboxService: OutboxService,
    private redisService: RedisService,
    private rabbitMQService: RabbitMQService,
    private googleAuthService: GoogleAuthService,
  ) {}

  async register(dto: RegisterDto) {
    const { email, password, full_name, role } = dto;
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

    return this.sendVerificationOtp({
      email: normalizedEmail,
      password_hash: passwordHash,
      full_name,
      role,
      otp: '',
      token: '',
    });
  }

  async verifyEmailOtp(dto: VerifyEmailOtpDto, ipAddress?: string, userAgent?: string) {
    const { email, otp } = dto;
    const normalizedEmail = email.toLowerCase().trim();
    const cachedRaw = await this.redisService.get<string | PendingRegistrationData>(`register_pending:${normalizedEmail}`);

    if (!cachedRaw) {
      throw new BadRequestException('Mã OTP không tồn tại hoặc đã hết hạn. Vui lòng gửi lại mã mới.');
    }

    const cached: PendingRegistrationData = typeof cachedRaw === 'string' ? JSON.parse(cachedRaw) : cachedRaw;

    if (cached.otp !== otp.trim()) {
      throw new BadRequestException('Mã OTP không chính xác. Vui lòng thử lại.');
    }

    const result = await this.completeRegistration(cached, ipAddress, userAgent);

    await Promise.all([
      this.redisService.del(`register_pending:${normalizedEmail}`),
      this.redisService.del(`register_token:${cached.token}`),
    ]);

    return result;
  }

  async verifyEmailToken(dto: VerifyEmailTokenDto, ipAddress?: string, userAgent?: string) {
    const { token, email: rawEmail } = dto;
    const cleanToken = token ? token.trim() : '';
    const emailFromToken = cleanToken ? await this.redisService.get<string>(`register_token:${cleanToken}`) : null;
    const email = (emailFromToken || rawEmail || '').toLowerCase().trim();

    if (!email) {
      throw new BadRequestException('Đường dẫn kích hoạt không hợp lệ hoặc đã hết hạn.');
    }

    const existing = await this.authAccountModel.findOne({ email });
    if (existing && existing.status === AccountStatus.ACTIVE) {
      const accountId = existing._id.toString();
      const tokens = await this.generateTokens(accountId, existing.user_id, existing.email, existing.role);
      return {
        user: {
          user_id: existing.user_id,
          email: existing.email,
          role: existing.role,
        },
        ...tokens,
      };
    }

    const cachedRaw = await this.redisService.get<string | PendingRegistrationData>(`register_pending:${email}`);
    if (!cachedRaw) {
      throw new BadRequestException('Thông tin phiên đăng ký đã hết hạn. Vui lòng thực hiện đăng ký lại.');
    }

    const cached: PendingRegistrationData = typeof cachedRaw === 'string' ? JSON.parse(cachedRaw) : cachedRaw;
    const result = await this.completeRegistration(cached, ipAddress, userAgent);

    await Promise.all([
      this.redisService.del(`register_pending:${email}`),
      cleanToken ? this.redisService.del(`register_token:${cleanToken}`) : Promise.resolve(),
    ]);

    return result;
  }

  async resendVerificationOtp(dto: ResendVerificationOtpDto) {
    const { email } = dto;
    const normalizedEmail = email.toLowerCase().trim();
    const cachedRaw = await this.redisService.get<string | PendingRegistrationData>(`register_pending:${normalizedEmail}`);

    if (!cachedRaw) {
      throw new BadRequestException('Phiên đăng ký đã hết hạn. Vui lòng thực hiện đăng ký lại.');
    }

    const cached: PendingRegistrationData = typeof cachedRaw === 'string' ? JSON.parse(cachedRaw) : cachedRaw;
    return this.sendVerificationOtp(cached);
  }

  private async sendVerificationOtp(data: PendingRegistrationData) {
    const { email, full_name, password_hash, role } = data;
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const token = uuidv4();
    const frontendUrl = this.configService.getOrThrow<string>('frontendUrl');
    const verificationUrl = `${frontendUrl}/verify-email?token=${token}&email=${encodeURIComponent(email)}`;

    const pendingData: PendingRegistrationData = {
      email,
      full_name,
      password_hash,
      role,
      otp,
      token,
    };

    await Promise.all([
      this.redisService.set(`register_pending:${email}`, JSON.stringify(pendingData), 300),
      this.redisService.set(`register_token:${token}`, email, 900),
      this.outboxService.createEvent('notification_queue', 'OTP_VERIFICATION', {
        event: 'OTP_VERIFICATION',
        email,
        full_name,
        otp,
        expire_minutes: 5,
        verification_url: verificationUrl,
        timestamp: new Date().toISOString(),
      }),
    ]);

    return {
      message: 'Mã OTP và liên kết kích hoạt đã được gửi tới email của bạn. Vui lòng kiểm tra hộp thư.',
      email,
      expire_minutes: 5,
    };
  }

  private async completeRegistration(data: PendingRegistrationData, ipAddress?: string, userAgent?: string) {
    const { email, full_name, password_hash, role } = data;
    const existing = await this.authAccountModel.findOne({ email });
    if (existing) {
      if (existing.status === AccountStatus.ACTIVE) {
        const accountId = existing._id.toString();
        const tokens = await this.generateTokens(accountId, existing.user_id, existing.email, existing.role);
        return {
          user: {
            user_id: existing.user_id,
            email: existing.email,
            role: existing.role,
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
      role,
      status: AccountStatus.ACTIVE,
    });

    const accountId = account._id.toString();
    const tokens = await this.generateTokens(accountId, account.user_id, account.email, account.role);

    await Promise.all([
      this.rabbitMQService.publish('auth_session_queue', {
        event: 'SESSION_TERMINATED',
        user_id: account.user_id,
        new_session_id: tokens.session_id,
      }),
      this.logAudit(accountId, AuthAuditAction.REGISTER, ipAddress, userAgent),
      this.saveRefreshToken(accountId, tokens.refresh_token, ipAddress),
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
        role: account.role,
      },
      ...tokens,
    };
  }

  async validateUser(email: string, password: string): Promise<any> {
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

  async login(user: any, ipAddress?: string, userAgent?: string) {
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

     await this.authRefreshTokenModel.updateMany(
      { account_id: account._id.toString(), is_revoked: false },
      { $set: { is_revoked: true } },
    );

    const tokens = await this.generateTokens(account._id.toString(), account.user_id, account.email, account.role, roleId);

    await Promise.all([
      account.save(),
      this.rabbitMQService.publish('auth_session_queue', {
        event: 'SESSION_TERMINATED',
        user_id: account.user_id,
        new_session_id: tokens.session_id,
      }),
      this.logAudit(account._id.toString(), AuthAuditAction.LOGIN_SUCCESS, ipAddress, userAgent),
      this.saveRefreshToken(account._id.toString(), tokens.refresh_token, ipAddress),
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
        this.logAudit(account._id.toString(), AuthAuditAction.REGISTER, ipAddress, userAgent),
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

    await this.authRefreshTokenModel.updateMany(
      { account_id: account._id.toString(), is_revoked: false },
      { $set: { is_revoked: true } },
    );

    const tokens = await this.generateTokens(account._id.toString(), account.user_id, account.email, account.role, roleId);

    await Promise.all([
      this.rabbitMQService.publish('auth_session_queue', {
        event: 'SESSION_TERMINATED',
        user_id: account.user_id,
        new_session_id: tokens.session_id,
      }),
      this.logAudit(account._id.toString(), AuthAuditAction.LOGIN_SUCCESS, ipAddress, userAgent),
      this.saveRefreshToken(account._id.toString(), tokens.refresh_token, ipAddress),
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
    const { refresh_token } = dto;
    let payload: any;
    try {
      const secret = this.configService.getOrThrow<string>('jwt.refreshSecret');
      payload = await this.jwtService.verifyAsync(refresh_token, { secret });
    } catch (e) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

   if (payload.session_id && payload.user_id) {
      const activeSession = await this.redisService.get<string>(`active_session:${payload.user_id}`);
      if (activeSession && activeSession !== payload.session_id) {
        throw new UnauthorizedException('Tài khoản của bạn vừa được đăng nhập trên một thiết bị khác. Bạn đã bị đăng xuất.');
      }
    }

    const storedToken = await this.authRefreshTokenModel.findOne({
      account_id: payload.sub,
      token_hash: refresh_token,
    });

    if (!storedToken) {
      throw new UnauthorizedException('Refresh token không tồn tại');
    }

    if (storedToken.is_revoked) {
      await this.authRefreshTokenModel.updateMany(
        { account_id: payload.sub },
        { $set: { is_revoked: true } },
      );
      throw new UnauthorizedException('Cảnh báo bảo mật: Refresh Token này đã bị sử dụng trước đó (Phát hiện Token bị đánh cắp)');
    }

    if (storedToken.expires_at < new Date()) {
      throw new UnauthorizedException('Refresh token đã hết hạn');
    }

    const account = await this.authAccountModel.findById(payload.sub);
    if (!account || account.status === AccountStatus.BLOCKED) {
      throw new UnauthorizedException('Invalid account or account blocked');
    }

    storedToken.is_revoked = true;

    const tokens = await this.generateTokens(
      account._id.toString(),
      account.user_id,
      account.email,
      account.role,
      undefined,
      payload.session_id,
    );

    await Promise.all([
      storedToken.save(),
      this.saveRefreshToken(account._id.toString(), tokens.refresh_token, ipAddress),
    ]);

    return tokens;
  }

  async logout(dto: RefreshTokenDto, ipAddress?: string, userAgent?: string) {
    const { refresh_token } = dto;
    let payload: any;
    try {
      const secret = this.configService.getOrThrow<string>('jwt.refreshSecret');
      payload = await this.jwtService.verifyAsync(refresh_token, { secret });

      if (payload && payload.sub) {
        await Promise.all([
          this.authRefreshTokenModel.updateMany(
            { account_id: payload.sub, is_revoked: false },
            { $set: { is_revoked: true } },
          ),
          payload.user_id ? this.redisService.del(`active_session:${payload.user_id}`) : Promise.resolve(),
          this.logAudit(payload.sub, AuthAuditAction.LOGOUT, ipAddress, userAgent),
        ]);
      }
    } catch (e) {
    }

    return { message: 'Logged out successfully' };
  }

  async changePassword(userId: string, dto: ChangePasswordDto, ipAddress?: string) {
    const { old_password, new_password } = dto;
    const account = await this.authAccountModel.findOne({ user_id: userId });
    if (!account) {
      throw new UnauthorizedException('Không tìm thấy tài khoản người dùng');
    }

    const isMatch = await bcrypt.compare(old_password, account.password_hash);
    if (!isMatch) {
      throw new UnauthorizedException('Mật khẩu hiện tại không chính xác');
    }

    if (old_password === new_password) {
      throw new BadRequestException('Mật khẩu mới không được trùng với mật khẩu hiện tại');
    }

    account.password_hash = await bcrypt.hash(new_password, 10);

    await Promise.all([
      account.save(),
      this.authRefreshTokenModel.updateMany(
        { account_id: account._id.toString(), is_revoked: false },
        { $set: { is_revoked: true } },
      ),
      this.logAudit(account._id.toString(), AuthAuditAction.PASSWORD_CHANGE, ipAddress),
    ]);

    return { message: 'Password changed successfully' };
  }

  async forgotPassword(dto: ForgotPasswordDto, ipAddress?: string, userAgent?: string) {
    const { email } = dto;
    const normalizedEmail = email.trim().toLowerCase();
    const account = await this.authAccountModel.findOne({
      email: normalizedEmail,
      status: AccountStatus.ACTIVE,
    });

    if (!account) {
      throw new NotFoundException(`Email [${email}] chưa được đăng ký trong hệ thống. Vui lòng đăng ký tài khoản trước!`);
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    await Promise.all([
      this.redisService.set(`forgot_pwd:${normalizedEmail}`, otp, 300),
      this.logAudit(account._id.toString(), AuthAuditAction.FORGOT_PASSWORD_REQUEST, ipAddress, userAgent),
      this.outboxService.createEvent('notification_queue', 'FORGOT_PASSWORD', {
        event: 'FORGOT_PASSWORD',
        user_id: account.user_id,
        email: account.email,
        full_name: account.full_name,
        otp,
        expire_minutes: 5,
        timestamp: new Date().toISOString(),
      }),
    ]);

    return {
      message: `Mã OTP xác thực đã được gửi tới email ${normalizedEmail}. Mã có hiệu lực trong 5 phút.`,
      email: normalizedEmail,
    };
  }

  async resetPassword(dto: ResetPasswordDto, ipAddress?: string, userAgent?: string) {
    const { email, otp, new_password } = dto;
    const normalizedEmail = email.trim().toLowerCase();
    const account = await this.authAccountModel.findOne({
      email: normalizedEmail,
      status: AccountStatus.ACTIVE,
    });

    if (!account) {
      throw new NotFoundException(`Tài khoản với email [${email}] không tồn tại hoặc đã bị khóa.`);
    }

    const cachedOtp = await this.redisService.get<string>(`forgot_pwd:${normalizedEmail}`);
    if (!cachedOtp) {
      throw new UnauthorizedException('Mã OTP đã hết hạn hoặc bạn chưa yêu cầu mã mới. Vui lòng gọi POST /auth/forgot-password để lấy mã!');
    }

    if (cachedOtp.toString() !== otp.trim()) {
      throw new UnauthorizedException('Mã OTP không chính xác. Vui lòng kiểm tra lại mã 6 số trong email của bạn!');
    }

    const passwordHash = await bcrypt.hash(new_password, 10);
    account.password_hash = passwordHash;
    await account.save();

    await Promise.all([
      this.redisService.del(`forgot_pwd:${normalizedEmail}`),
      this.authRefreshTokenModel.deleteMany({ account_id: account._id }),
      this.logAudit(account._id.toString(), AuthAuditAction.PASSWORD_RESET_SUCCESS, ipAddress, userAgent),
    ]);

    return {
      message: 'Đặt lại mật khẩu thành công! Bạn có thể đăng nhập ngay bằng mật khẩu mới.',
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
    const isPremium = isPremiumCached === 'true' || isPremiumCached === '1';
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

    const account = await this.authAccountModel.create({
      user_id: userId,
      email: normalizedEmail,
      full_name,
      password_hash: passwordHash,
      provider: AuthProvider.LOCAL,
      role: role || 'ADMIN',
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
    if (dto.role) account.role = dto.role;
    if (dto.status) account.status = dto.status as any;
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
    if (!role || !role.permissions) return [];
    return (role.permissions as any[]).map((p: any) => ({
      _id: p._id,
      method: (p.method || 'GET').toUpperCase(),
      api_path: p.api_path || '',
      module: p.module || '',
      name: p.name || '',
    }));
  }

  private async generateTokens(
    accountId: string,
    userId: string,
    email: string,
    role: string,
    roleId?: string,
    existingSessionId?: string,
  ) {
    const sessionId = existingSessionId || `sess_${uuidv4()}`;
    const payload: any = { sub: accountId, user_id: userId, email, role, session_id: sessionId };
    if (roleId) payload.role_id = roleId;

    const accessSecret = this.configService.getOrThrow<string>('jwt.accessSecret');
    const refreshSecret = this.configService.getOrThrow<string>('jwt.refreshSecret');
    const accessExpiresIn = this.configService.getOrThrow<string>('jwt.accessExpiresIn');
    const refreshExpiresIn = this.configService.getOrThrow<string>('jwt.refreshExpiresIn');

    const accessToken = await this.jwtService.signAsync(payload, {
      secret: accessSecret,
      expiresIn: accessExpiresIn,
    });

    const refreshToken = await this.jwtService.signAsync(payload, {
      secret: refreshSecret,
      expiresIn: refreshExpiresIn,
    });

    await this.redisService.set(`active_session:${userId}`, sessionId, 7 * 24 * 3600);

    return {
      access_token: accessToken,
      refresh_token: refreshToken,
      token_type: 'Bearer',
      session_id: sessionId,
    };
  }

  private async saveRefreshToken(accountId: string, token: string, ipAddress?: string) {
    const decoded = this.jwtService.decode<{ exp?: number }>(token);
    const expiresAt = decoded?.exp ? new Date(decoded.exp * 1000) : new Date(Date.now() + 7 * 24 * 3600 * 1000);

    await this.authRefreshTokenModel.create({
      account_id: accountId,
      token_hash: token,
      expires_at: expiresAt,
      created_by_ip: ipAddress,
    });
  }

  private async logAudit(accountId: string, action: AuthAuditAction, ipAddress?: string, userAgent?: string) {
    await this.authAuditLogModel.create({
      account_id: accountId,
      action,
      ip_address: ipAddress,
      user_agent: userAgent,
    });
  }
}
