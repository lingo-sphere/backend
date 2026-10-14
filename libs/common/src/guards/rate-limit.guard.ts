// Guard kiểm tra và chặn các yêu cầu vượt quá tần suất cho phép bằng Redis.

import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RedisService } from '@libs/common/src/redis/redis.service';
import { RATE_LIMIT_KEY, RateLimitOptions } from '@libs/common/src/decorators/rate-limit.decorator';

@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly redisService: RedisService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const options = this.reflector.getAllAndOverride<RateLimitOptions>(RATE_LIMIT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!options) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const forwarded = request.headers['x-forwarded-for'];
    const ip = typeof forwarded === 'string'
      ? forwarded.split(',')[0].trim()
      : (request.ip || request.socket?.remoteAddress || '127.0.0.1');

    const path = request.route?.path || request.path || 'global';
    const key = `ratelimit:${path}:${ip}`;

    const currentCount = await this.redisService.incr(key, options.duration);

    if (currentCount > options.points) {
      const message = options.message || 'Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau ít phút.';
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          message,
          error: 'Too Many Requests',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return true;
  }
}
