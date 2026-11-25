// Service quản lý kết nối Redis, lưu trữ cache và atomic locking setNx.

import { Inject, Injectable, Logger } from '@nestjs/common';
import Redis from 'ioredis';

@Injectable()
export class RedisService {
  private readonly logger = new Logger(RedisService.name);

  constructor(@Inject('REDIS_CLIENT') private readonly client: Redis) {}

  getClient(): Redis {
    return this.client;
  }

  async ping(): Promise<boolean> {
    try {
      if (this.client.status !== 'ready' && this.client.status !== 'connecting') return false;
      return (await this.client.ping()) === 'PONG';
    } catch {
      return false;
    }
  }

  async get<T = unknown>(key: string): Promise<T | null> {
    try {
      const data = await this.client.get(key);
      if (!data) return null;
      try {
        return JSON.parse(data) as T;
      } catch {
        return data as unknown as T;
      }
    } catch (err: unknown) {
      const msg = (err as Error)?.message || 'Lỗi không xác định';
      this.logger.error(`[Redis Get Error] Lỗi đọc key [${key}]: ${msg}`);
      return null;
    }
  }

  async set<T = unknown>(key: string, value: T, ttlSeconds: number = 3600): Promise<void> {
    try {
      const payload = typeof value === 'string' ? value : JSON.stringify(value);
      if (ttlSeconds > 0) {
        await this.client.setex(key, ttlSeconds, payload);
      } else {
        await this.client.set(key, payload);
      }
    } catch (err: unknown) {
      const msg = (err as Error)?.message || 'Lỗi không xác định';
      this.logger.error(`[Redis Set Error] Lỗi ghi key [${key}]: ${msg}`);
    }
  }

  async del(...keys: string[]): Promise<void> {
    try {
      if (keys.length > 0) {
        await this.client.del(...keys);
      }
    } catch (err: unknown) {
      const msg = (err as Error)?.message || 'Lỗi không xác định';
      this.logger.error(`[Redis Del Error] Lỗi xóa key: ${msg}`);
    }
  }

  async delByPattern(pattern: string): Promise<void> {
    return new Promise((resolve) => {
      try {
        const stream = this.client.scanStream({ match: pattern, count: 100 });
        stream.on('data', async (keys: string[]) => {
          if (keys.length > 0) {
            const pipeline = this.client.pipeline();
            keys.forEach((key) => pipeline.del(key));
            await pipeline.exec().catch(() => null);
          }
        });
        stream.on('end', () => resolve());
        stream.on('error', (err: unknown) => {
          const msg = (err as Error)?.message || 'Lỗi không xác định';
          this.logger.error(`[Redis Scan Error] Lỗi xóa pattern [${pattern}]: ${msg}`);
          resolve();
        });
      } catch (err: unknown) {
        const msg = (err as Error)?.message || 'Lỗi không xác định';
        this.logger.error(`[Redis Scan Error] Lỗi xóa pattern [${pattern}]: ${msg}`);
        resolve();
      }
    });
  }

  async setNx(key: string, value: string = '1', ttlSeconds: number = 86400): Promise<boolean> {
    try {
      const result = await this.client.set(key, value, 'EX', ttlSeconds, 'NX');
      return result === 'OK';
    } catch (err: unknown) {
      const msg = (err as Error)?.message || 'Lỗi không xác định';
      this.logger.error(`[Redis SetNx Error] Lỗi ghi key [${key}]: ${msg}`);
      return false;
    }
  }

  async incr(key: string, ttlSeconds?: number): Promise<number> {
    try {
      const current = await this.client.incr(key);
      if (current === 1 && ttlSeconds && ttlSeconds > 0) {
        await this.client.expire(key, ttlSeconds);
      }
      return current;
    } catch (err: unknown) {
      const msg = (err as Error)?.message || 'Lỗi không xác định';
      this.logger.error(`[Redis Incr Error] Lỗi tăng key [${key}]: ${msg}`);
      return 1;
    }
  }
}
