/**
 * @file local.strategy.ts
 * @description Passport strategy xử lý xác thực phiên đăng nhập người dùng
 */

import { PassportStrategy } from '@nestjs/passport';
import { Strategy } from 'passport-local';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { AuthServiceService } from '@apps/auth-service/src/auth-service.service';

@Injectable()
export class LocalStrategy extends PassportStrategy(Strategy) {
  constructor(private authService: AuthServiceService) {
    super({ usernameField: 'email' });
  }

  async validate(username: string, password: string): Promise<Record<string, unknown>> {
    const user = await this.authService.validateUser(username, password);
    if (!user) {
      throw new UnauthorizedException('Tên đăng nhập hoặc mật khẩu không đúng');
    }
    return user as unknown as Record<string, unknown>;
  }
}
