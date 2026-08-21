import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { v4 as uuidv4 } from 'uuid';
import {
  AuthAccount,
  AuthAccountDocument,
  AccountStatus,
} from '@apps/auth-service/src/schemas/auth-account.schema';
import {
  AuthRefreshToken,
  AuthRefreshTokenDocument,
} from '@apps/auth-service/src/schemas/auth-refresh-token.schema';
import {
  AuthAuditLog,
  AuthAuditLogDocument,
  AuthAuditAction,
} from '@apps/auth-service/src/schemas/auth-audit-log.schema';

import { RegisterDto } from '@apps/auth-service/src/dto/register.dto';
import { RefreshTokenDto } from '@apps/auth-service/src/dto/refresh-token.dto';
import { ChangePasswordDto } from '@apps/auth-service/src/dto/change-password.dto';
import { OutboxService, RabbitMQService } from '@libs/common/src';

@Injectable()
export class AuthServiceService {
  constructor(
    @InjectModel(AuthAccount.name) private authAccountModel: Model<AuthAccountDocument>,
    @InjectModel(AuthRefreshToken.name) private authRefreshTokenModel: Model<AuthRefreshTokenDocument>,
    @InjectModel(AuthAuditLog.name) private authAuditLogModel: Model<AuthAuditLogDocument>,
    private jwtService: JwtService,
    private configService: ConfigService,
    private rabbitMQService: RabbitMQService,
    private outboxService: OutboxService,
  ) {}

  async register(dto: RegisterDto, ipAddress: string, userAgent: string) {
    const existing = await this.authAccountModel.findOne({ email: dto.email.toLowerCase() });
    if (existing) {
      throw new ConflictException('Email already registered');
    }

    const userId = `usr_${uuidv4()}`;
    const passwordHash = await bcrypt.hash(dto.password, 10);

    const account = await this.authAccountModel.create({
      user_id: userId,
      email: dto.email.toLowerCase(),
      password_hash: passwordHash,
      role: dto.role,
      status: AccountStatus.ACTIVE,
    });

    await this.logAudit(account._id.toString(), AuthAuditAction.REGISTER, ipAddress, userAgent);

    // 🛡️ TRANSACTIONAL OUTBOX PATTERN: Đảm bảo 100% không bao giờ mất Event khi RabbitMQ sập
    await this.outboxService.createEvent('notification_queue', 'WELCOME_EMAIL', {
      event: 'WELCOME_EMAIL',
      user_id: account.user_id,
      email: account.email,
      full_name: dto.full_name,
      timestamp: new Date().toISOString(),
    });

    await this.outboxService.createEvent('user_profile_queue', 'USER_REGISTERED', {
      event: 'USER_REGISTERED',
      user_id: account.user_id,
      email: account.email,
      full_name: dto.full_name,
      timestamp: new Date().toISOString(),
    });

    const tokens = await this.generateTokens(account._id.toString(), account.user_id, account.email, account.role);
    await this.saveRefreshToken(account._id.toString(), tokens.refresh_token, ipAddress);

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
    const account = await this.authAccountModel.findById(user._id);
    if (!account || account.status === AccountStatus.BLOCKED) {
      throw new UnauthorizedException('Account is blocked or invalid');
    }

    account.last_login_at = new Date();
    if (ipAddress) account.last_login_ip = ipAddress;
    await account.save();

    await this.logAudit(account._id.toString(), AuthAuditAction.LOGIN_SUCCESS, ipAddress, userAgent);

    const tokens = await this.generateTokens(account._id.toString(), account.user_id, account.email, account.role);
    await this.saveRefreshToken(account._id.toString(), tokens.refresh_token, ipAddress);

    return {
      user: {
        user_id: account.user_id,
        email: account.email,
        role: account.role,
      },
      ...tokens,
    };
  }

  async refreshToken(dto: RefreshTokenDto, ipAddress?: string) {
    let payload: any;
    try {
      const secret = this.configService.getOrThrow<string>('jwt.refreshSecret');
      payload = await this.jwtService.verifyAsync(dto.refresh_token, { secret });
    } catch (e) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    const storedToken = await this.authRefreshTokenModel.findOne({
      account_id: payload.sub,
      token_hash: dto.refresh_token,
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
    await storedToken.save();

    const tokens = await this.generateTokens(account._id.toString(), account.user_id, account.email, account.role);
    await this.saveRefreshToken(account._id.toString(), tokens.refresh_token, ipAddress);

    return tokens;
  }

  async logout(dto: RefreshTokenDto, ipAddress?: string, userAgent?: string) {
    let payload: any;
    try {
      const secret = this.configService.getOrThrow<string>('jwt.refreshSecret');
      payload = await this.jwtService.verifyAsync(dto.refresh_token, { secret });

      if (payload && payload.sub) {
        await this.authRefreshTokenModel.updateMany(
          { account_id: payload.sub, is_revoked: false },
          { $set: { is_revoked: true } },
        );
        await this.logAudit(payload.sub, AuthAuditAction.LOGOUT, ipAddress, userAgent);
      }
    } catch (e) {
    }

    return { message: 'Logged out successfully' };
  }

  async changePassword(userId: string, dto: ChangePasswordDto, ipAddress?: string) {
    const account = await this.authAccountModel.findOne({ user_id: userId });
    if (!account) {
      throw new UnauthorizedException('User not found');
    }

    const isMatch = await bcrypt.compare(dto.old_password, account.password_hash);
    if (!isMatch) {
      throw new UnauthorizedException('Incorrect old password');
    }

    account.password_hash = await bcrypt.hash(dto.new_password, 10);
    await account.save();

    await this.authRefreshTokenModel.updateMany(
      { account_id: account._id.toString(), is_revoked: false },
      { $set: { is_revoked: true } },
    );

    await this.logAudit(account._id.toString(), AuthAuditAction.PASSWORD_CHANGE, ipAddress);

    return { message: 'Password changed successfully' };
  }

  async getMe(userId: string) {
    const account = await this.authAccountModel.findOne({ user_id: userId }).select('-password_hash');
    if (!account) {
      throw new UnauthorizedException('User not found');
    }
    return account;
  }

  private async generateTokens(
    accountId: string,
    userId: string,
    email: string,
    role: string,
  ) {
    const payload = { sub: accountId, user_id: userId, email, role };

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

    return {
      access_token: accessToken,
      refresh_token: refreshToken,
      token_type: 'Bearer',
    };
  }

  private async saveRefreshToken(accountId: string, token: string, ipAddress?: string) {
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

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
