// Service quản lý khởi tạo, xác thực, làm mới và thu hồi JWT tokens và phiên đăng nhập.

import * as crypto from 'crypto';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import {
  AccountStatus,
  AuthAccount,
  AuthAccountDocument,
} from '@apps/auth-service/src/schemas/auth-account.schema';
import {
  AuthRefreshToken,
  AuthRefreshTokenDocument,
} from '@apps/auth-service/src/schemas/auth-refresh-token.schema';
import { AuthAuditAction } from '@apps/auth-service/src/schemas/auth-audit-log.schema';
import { RefreshTokenDto } from '@apps/auth-service/src/dto/refresh-token.dto';
import { RedisService } from '@libs/common/src';
import { AuditService } from '@apps/auth-service/src/services/audit.service';

export interface TokenPayload {
  sub: string;
  user_id: string;
  email: string;
  role: string;
  role_id?: string;
  session_id: string;
}

export interface AuthTokens {
  access_token: string;
  refresh_token: string;
  token_type: string;
  session_id: string;
}

@Injectable()
export class TokenService {
  private readonly REFRESH_GRACE_TTL_SECONDS = 15;

  constructor(
    @InjectModel(AuthRefreshToken.name) private authRefreshTokenModel: Model<AuthRefreshTokenDocument>,
    @InjectModel(AuthAccount.name) private authAccountModel: Model<AuthAccountDocument>,
    private jwtService: JwtService,
    private configService: ConfigService,
    private redisService: RedisService,
    private auditService: AuditService,
  ) {}

  async generateTokens(
    accountId: string,
    userId: string,
    email: string,
    role: string,
    roleId?: string,
    existingSessionId?: string,
  ): Promise<AuthTokens> {
    const sessionId = existingSessionId || `sess_${uuidv4()}`;
    const payload: TokenPayload = {
      sub: accountId,
      user_id: userId,
      email,
      role,
      session_id: sessionId,
      ...(roleId ? { role_id: roleId } : {}),
    };

    const accessSecret = this.configService.getOrThrow<string>('jwt.accessSecret');
    const refreshSecret = this.configService.getOrThrow<string>('jwt.refreshSecret');
    const accessExpiresIn = this.configService.getOrThrow<string>('jwt.accessExpiresIn');
    const refreshExpiresIn = this.configService.getOrThrow<string>('jwt.refreshExpiresIn');

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(payload, {
        secret: accessSecret,
        expiresIn: accessExpiresIn,
      }),
      this.jwtService.signAsync(payload, {
        secret: refreshSecret,
        expiresIn: refreshExpiresIn,
      }),
    ]);

    const isStaff = role === 'ADMIN' || role === 'INSTRUCTOR';
    const sessionKey = isStaff ? `active_session:${userId}:admin` : `active_session:${userId}:client`;
    await Promise.all([
      this.redisService.set(sessionKey, sessionId, 7 * 24 * 3600),
      this.redisService.set(`active_session:${userId}`, sessionId, 7 * 24 * 3600),
    ]);

    return {
      access_token: accessToken,
      refresh_token: refreshToken,
      token_type: 'Bearer',
      session_id: sessionId,
    };
  }

  private hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  async saveRefreshToken(accountId: string, token: string, ipAddress?: string): Promise<void> {
    const decoded = this.jwtService.decode<{ exp?: number }>(token);
    const expiresAt = decoded?.exp ? new Date(decoded.exp * 1000) : new Date(Date.now() + 7 * 24 * 3600 * 1000);

    await this.authRefreshTokenModel.create({
      account_id: accountId,
      token_hash: this.hashToken(token),
      expires_at: expiresAt,
      created_by_ip: ipAddress,
    });
  }

  async revokeAccountTokens(accountId: string): Promise<void> {
    await this.authRefreshTokenModel.updateMany(
      { account_id: accountId, is_revoked: false },
      { $set: { is_revoked: true } },
    );
  }

  private buildRefreshGraceKey(hashedToken: string): string {
    return `refresh_grace:${hashedToken}`;
  }

  private async waitForGraceTokens(graceKey: string): Promise<AuthTokens | null> {
    for (let attempt = 0; attempt < 8; attempt++) {
      const cached = await this.redisService.get<AuthTokens>(graceKey);
      if (cached?.access_token && cached?.refresh_token) {
        return cached;
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    return null;
  }

  async refreshToken(dto: RefreshTokenDto, ipAddress?: string): Promise<AuthTokens> {
    const { refresh_token } = dto;
    let payload: TokenPayload;

    try {
      const secret = this.configService.getOrThrow<string>('jwt.refreshSecret');
      payload = await this.jwtService.verifyAsync<TokenPayload>(refresh_token, { secret });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    if (payload.session_id && payload.user_id) {
      const isStaff = payload.role === 'ADMIN' || payload.role === 'INSTRUCTOR';
      const sessionKey = isStaff ? `active_session:${payload.user_id}:admin` : `active_session:${payload.user_id}:client`;
      let activeSession = await this.redisService.get<string>(sessionKey);
      if (!activeSession) {
        activeSession = await this.redisService.get<string>(`active_session:${payload.user_id}`);
      }
      if (activeSession && activeSession !== payload.session_id) {
        throw new UnauthorizedException('Tài khoản của bạn vừa được đăng nhập trên một thiết bị khác. Bạn đã bị đăng xuất.');
      }
    }

    const hashedToken = this.hashToken(refresh_token);
    const graceKey = this.buildRefreshGraceKey(hashedToken);
    const now = new Date();

    const claimedToken = await this.authRefreshTokenModel.findOneAndUpdate(
      {
        account_id: payload.sub,
        token_hash: { $in: [hashedToken, refresh_token] },
        is_revoked: false,
      },
      {
        $set: {
          is_revoked: true,
          revoked_at: now,
        },
      },
      { new: true },
    );

    if (!claimedToken) {
      const existingToken = await this.authRefreshTokenModel.findOne({
        account_id: payload.sub,
        token_hash: { $in: [hashedToken, refresh_token] },
      });

      if (!existingToken) {
        throw new UnauthorizedException('Refresh token không tồn tại');
      }

      if (existingToken.expires_at < now) {
        throw new UnauthorizedException('Refresh token đã hết hạn');
      }

      const revokedAtMs = existingToken.revoked_at ? existingToken.revoked_at.getTime() : 0;
      const withinGraceWindow =
        revokedAtMs > 0 && now.getTime() - revokedAtMs <= this.REFRESH_GRACE_TTL_SECONDS * 1000;

      if (withinGraceWindow) {
        const graceTokens = await this.waitForGraceTokens(graceKey);
        if (graceTokens) {
          const account = await this.authAccountModel.findById(payload.sub);
          if (!account || account.status === AccountStatus.BLOCKED) {
            throw new UnauthorizedException('Invalid account or account blocked');
          }
          return graceTokens;
        }
      }

      await this.authRefreshTokenModel.updateMany(
        { account_id: payload.sub },
        { $set: { is_revoked: true } },
      );
      throw new UnauthorizedException('Cảnh báo bảo mật: Refresh Token này đã bị sử dụng trước đó (Phát hiện Token bị đánh cắp)');
    }

    if (claimedToken.expires_at < now) {
      throw new UnauthorizedException('Refresh token đã hết hạn');
    }

    const account = await this.authAccountModel.findById(payload.sub);
    if (!account || account.status === AccountStatus.BLOCKED) {
      throw new UnauthorizedException('Invalid account or account blocked');
    }

    const tokens = await this.generateTokens(
      account._id.toString(),
      account.user_id,
      account.email,
      account.role,
      account.role_id,
      payload.session_id,
    );

    await Promise.all([
      this.redisService.set<AuthTokens>(graceKey, tokens, this.REFRESH_GRACE_TTL_SECONDS),
      this.saveRefreshToken(account._id.toString(), tokens.refresh_token, ipAddress),
    ]);

    return tokens;
  }

  async logout(dto: RefreshTokenDto, ipAddress?: string, userAgent?: string): Promise<{ message: string }> {
    const { refresh_token } = dto;

    try {
      const secret = this.configService.getOrThrow<string>('jwt.refreshSecret');
      const payload = await this.jwtService.verifyAsync<TokenPayload>(refresh_token, { secret });

      if (payload && payload.sub) {
        await Promise.all([
          this.authRefreshTokenModel.updateMany(
            { account_id: payload.sub, is_revoked: false },
            { $set: { is_revoked: true } },
          ),
          this.redisService.del(this.buildRefreshGraceKey(this.hashToken(refresh_token))),
          payload.user_id
            ? Promise.all([
                this.redisService.del(payload.role === 'ADMIN' || payload.role === 'INSTRUCTOR' ? `active_session:${payload.user_id}:admin` : `active_session:${payload.user_id}:client`),
                this.redisService.del(`active_session:${payload.user_id}`),
              ])
            : Promise.resolve(),
          this.auditService.logAudit(payload.sub, AuthAuditAction.LOGOUT, ipAddress, userAgent),
        ]);
      }
    } catch {}

    return { message: 'Logged out successfully' };
  }
}
