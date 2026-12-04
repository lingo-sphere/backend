// Passport strategy xử lý xác thực phiên đăng nhập người dùng.
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PassportStrategy } from '@nestjs/passport';
import { Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RedisService } from '@libs/common/src/redis/redis.service';
import { isStaffRole } from '@libs/common/src/constants/rbac.constants';
import { DiscoveryClientService, DiscoveryHttpError } from '@libs/config/src';

export interface IUserPayload {
  sub: string;
  user_id: string;
  email: string;
  role: string;
  role_id?: string;
  session_id?: string;
}

interface AuthenticatedAccount {
  _id: string;
  user_id: string;
  email: string;
  role: string;
  role_id?: string;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private readonly configService: ConfigService,
    private readonly redisService: RedisService,
    private readonly discoveryClientService: DiscoveryClientService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.getOrThrow<string>('jwt.accessSecret'),
    });
  }

  async validate(payload: IUserPayload) {
    const { sub, user_id, session_id } = payload;
    if (!sub || !user_id) {
      throw new UnauthorizedException('Token không chứa thông tin tài khoản hợp lệ');
    }

    const account = await this.discoveryClientService.callService<AuthenticatedAccount>(
      'auth-service',
      `/auth/identity/${encodeURIComponent(user_id)}`,
      { timeout: 3000, throwOnHttpError: true },
    ).catch((error: unknown) => {
      if (error instanceof DiscoveryHttpError && error.status === 401) {
        const body = error.responseBody;
        const upstreamMessage =
          body && typeof body === 'object' && 'message' in body && typeof (body as { message?: unknown }).message === 'string'
            ? (body as { message: string }).message
            : 'Tài khoản không còn hoạt động';
        throw new UnauthorizedException(upstreamMessage);
      }
      throw new ServiceUnavailableException('Không thể xác minh quyền tài khoản');
    });

    if (!account) {
      throw new ServiceUnavailableException('Không thể xác minh quyền tài khoản');
    }
    if (account._id !== sub || account.user_id !== user_id) {
      throw new UnauthorizedException('Thông tin tài khoản không khớp token');
    }

    if (session_id && user_id) {
      const isStaff = isStaffRole(account.role);
      const sessionKey = isStaff ? `active_session:${user_id}:admin` : `active_session:${user_id}:client`;
      let activeSession = await this.redisService.get<string>(sessionKey);
      if (!activeSession) {
        activeSession = await this.redisService.get<string>(`active_session:${user_id}`);
      }
      if (activeSession && activeSession !== session_id) {
        throw new UnauthorizedException('Tài khoản của bạn vừa được đăng nhập trên một thiết bị khác. Bạn đã bị đăng xuất.');
      }
    }

    return { ...account, session_id };
  }
}
