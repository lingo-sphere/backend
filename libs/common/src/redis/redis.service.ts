import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client: Redis | null = null;
  private isConnected = false;

  constructor(private readonly configService: ConfigService) {}

  async onModuleInit() {
    this.connect();
  }

  async onModuleDestroy() {
    if (this.client) {
      await this.client.quit();
    }
  }

  private connect() {
    try {
      const host = this.configService.get<string>('redis.host') || process.env.REDIS_HOST || 'localhost';
      const port = this.configService.get<number>('redis.port') || parseInt(process.env.REDIS_PORT || '6379', 10);

      let hasLoggedError = false;

      this.client = new Redis({
        host,
        port,
        enableOfflineQueue: false,
        maxRetriesPerRequest: 1,
        retryStrategy: (times) => {
          if (times > 3) {
            return null;
          }
          return 3000;
        },
      });

      this.client.on('connect', () => {
        this.isConnected = true;
        this.logger.log(`Connected to Redis Cache at ${host}:${port}`);
      });

      this.client.on('error', (err) => {
        this.isConnected = false;
        if (!hasLoggedError) {
          this.logger.warn(`Redis Cache Offline (Chưa bật Redis server tại ${host}:${port}): ${err.message}`);
          hasLoggedError = true;
        }
      });
    } catch (error: any) {
      this.logger.warn(`Redis Cache connection deferred: ${error.message}`);
    }
  }

  async ping(): Promise<boolean> {
    try {
      if (!this.client || !this.isConnected) return false;
      const res = await this.client.ping();
      return res === 'PONG';
    } catch {
      return false;
    }
  }

  async get<T>(key: string): Promise<T | null> {
    try {
      if (!this.client || !this.isConnected) return null;
      const data = await this.client.get(key);
      if (!data) return null;
      return JSON.parse(data) as T;
    } catch (e) {
      return null;
    }
  }

  async set(key: string, value: any, ttlSeconds: number = 3600): Promise<void> {
    try {
      if (!this.client || !this.isConnected) return;
      const payload = JSON.stringify(value);
      if (ttlSeconds > 0) {
        await this.client.setex(key, ttlSeconds, payload);
      } else {
        await this.client.set(key, payload);
      }
    } catch (e) {
    }
  }

  async del(key: string): Promise<void> {
    try {
      if (!this.client || !this.isConnected) return;
      await this.client.del(key);
    } catch (e) {
    }
  }
}
