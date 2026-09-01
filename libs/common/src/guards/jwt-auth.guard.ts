/**
 * @file jwt-auth.guard.ts
 * @description Guard bảo vệ định tuyến và kiểm tra quyền truy cập API
 */

import {
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { IS_PUBLIC_KEY } from '@libs/common/src/decorators/customize.decorator';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private reflector: Reflector) {
    super();
  }

  async canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const request = context.switchToHttp().getRequest();
    const hasAuthHeader = Boolean(request.headers?.authorization);

    if (isPublic && !hasAuthHeader) {
      return true;
    }

    try {
      const result = await (super.canActivate(context) as Promise<boolean>);
      return result;
    } catch (err) {
      if (isPublic) {
        return true;
      }
      throw err;
    }
  }

  handleRequest<TUser = unknown>(err: unknown, user: TUser, _info: unknown): TUser {
    if (err || !user) {
      throw err || new UnauthorizedException('Token không hợp lệ hoặc đã hết hạn');
    }
    return user;
  }
}
