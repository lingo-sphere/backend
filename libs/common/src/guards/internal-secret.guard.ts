// Guard bảo vệ các microservices nội bộ chỉ cho phép truy cập từ API Gateway hoặc liên dịch vụ hợp lệ.

import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { SKIP_INTERNAL_SECRET_GUARD_KEY } from '@libs/common/src/decorators/customize.decorator';

@Injectable()
export class InternalSecretGuard implements CanActivate {
  constructor(
    private readonly configService: ConfigService,
    private readonly reflector: Reflector,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== 'http') {
      return true;
    }

    const isSkipped = this.reflector.getAllAndOverride<boolean>(
      SKIP_INTERNAL_SECRET_GUARD_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (isSkipped) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request>();
    const expectedSecret = this.configService.getOrThrow<string>('INTERNAL_GATEWAY_SECRET');
    const rawIncomingSecret = request.headers['x-internal-secret'];
    const incomingSecret = Array.isArray(rawIncomingSecret)
      ? rawIncomingSecret[0]
      : rawIncomingSecret;

    if (!incomingSecret || incomingSecret !== expectedSecret) {
      throw new ForbiddenException(
        'Truy cập trực tiếp dịch vụ nội bộ bị từ chối. Mọi yêu cầu phải đi qua API Gateway.',
      );
    }

    return true;
  }
}

