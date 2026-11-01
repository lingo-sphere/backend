// Service quản lý tính bất biến và ngăn ngừa trùng lặp sự kiện bất đồng bộ qua Redis.

import { Injectable, Logger } from '@nestjs/common';
import { RedisService } from '@libs/common/src/redis/redis.service';

@Injectable()
export class IdempotencyService {
  private readonly logger = new Logger(IdempotencyService.name);

  constructor(private readonly redisService: RedisService) {}

  async checkAndLock(key: string, ttlSeconds: number = 86400): Promise<boolean> {
    if (!key) return true;
    const redisKey = `idempotency:${key}`;
    const safeTtl = Math.max(86400, ttlSeconds);
    const acquired = await this.redisService.setNx(redisKey, 'PROCESSING', safeTtl);
    if (!acquired) {
      this.logger.warn(`[Idempotency] Phát hiện sự kiện trùng lặp đã hoặc đang được xử lý: [${key}]`);
      return false;
    }
    return true;
  }

  async markSuccess(key: string, ttlSeconds: number = 86400): Promise<void> {
    if (!key) return;
    const redisKey = `idempotency:${key}`;
    const safeTtl = Math.max(86400, ttlSeconds);
    await this.redisService.set(redisKey, 'PROCESSED', safeTtl);
  }

  async unlock(key: string): Promise<void> {
    if (!key) return;
    const redisKey = `idempotency:${key}`;
    await this.redisService.del(redisKey);
  }
}
