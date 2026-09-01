/**
 * @file redis.module.ts
 * @description Module cấu hình các thành phần (controllers, providers) cho redis
 */

import { Global, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { RedisService } from '@libs/common/src/redis/redis.service';

export const REDIS_CLIENT = 'REDIS_CLIENT';

@Global()
@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: REDIS_CLIENT,
      useFactory: (configService: ConfigService) => {
        const redisUrl = configService.get<string>('redis.url');
        let client: Redis;

        if (redisUrl) {
          client = new Redis(redisUrl, {
            lazyConnect: false,
            enableOfflineQueue: true,
            retryStrategy: (times) => Math.min(times * 1000, 3000),
          });
        } else {
          const host = configService.get<string>('redis.host');
          const port = Number(configService.get<number>('redis.port'));
          const password = configService.get<string>('redis.password');

          client = new Redis({
            host,
            port,
            password: password || undefined,
            lazyConnect: false,
            enableOfflineQueue: true,
            retryStrategy: (times) => Math.min(times * 1000, 3000),
          });
        }

        client.on('error', () => {});

        return client;
      },
      inject: [ConfigService],
    },
    RedisService,
  ],
  exports: [REDIS_CLIENT, RedisService],
})
export class RedisModule {}
