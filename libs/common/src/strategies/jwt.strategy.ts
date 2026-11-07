// Passport strategy xử lý xác thực phiên đăng nhập người dùng.
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PassportStrategy } from '@nestjs/passport';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RedisService } from '@libs/common/src/redis/redis.service';

export interface IUserPayload {
  sub: string;
  user_id: string;
  email: string;
  role: string;
  role_id?: string;
  session_id?: string;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private readonly configService: ConfigService,
    private readonly redisService: RedisService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.getOrThrow<string>('jwt.accessSecret'),
    });
  }

  async validate(payload: IUserPayload) {
    const { sub, user_id, email, role, role_id, session_id } = payload;

    if (session_id && user_id) {
      const isStaff = role === 'ADMIN' || role === 'INSTRUCTOR';
      const sessionKey = isStaff ? `active_session:${user_id}:admin` : `active_session:${user_id}:client`;
      let activeSession = await this.redisService.get<string>(sessionKey);
      if (!activeSession) {
        activeSession = await this.redisService.get<string>(`active_session:${user_id}`);
      }
      if (activeSession && activeSession !== session_id) {
        throw new UnauthorizedException('Tài khoản của bạn vừa được đăng nhập trên một thiết bị khác. Bạn đã bị đăng xuất.');
      }
    }

    return { _id: sub, user_id, email, role, role_id, session_id };
  }
}
