// Guard bảo vệ định tuyến và kiểm tra quyền truy cập API kết hợp xác thực nội bộ.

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

    const expectedSecret = process.env.INTERNAL_GATEWAY_SECRET;
    const rawIncomingSecret = request.headers?.['x-internal-secret'];
    const incomingSecret = Array.isArray(rawIncomingSecret)
      ? rawIncomingSecret[0]
      : rawIncomingSecret;
    const authHeader = request.headers?.authorization as string | undefined;

    if (
      expectedSecret &&
      (incomingSecret === expectedSecret ||
        (authHeader && authHeader === `Bearer internal_${expectedSecret}`))
    ) {
      if (request.headers?.['x-user-id']) {
        request.user = {
          _id: String(request.headers['x-user-id']),
          user_id: String(request.headers['x-user-id']),
          email: String(request.headers['x-user-email'] || ''),
          role: String(request.headers['x-user-role'] || 'STUDENT'),
        };
      } else {
        request.user = {
          _id: 'internal_service',
          user_id: 'internal_service',
          email: 'system@internal',
          role: 'ADMIN',
        };
      }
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
