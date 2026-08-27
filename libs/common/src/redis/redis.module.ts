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
        const host = configService.getOrThrow<string>('redis.host');
        const port = Number(configService.getOrThrow<number>('redis.port'));
        const password = configService.get<string>('redis.password');

        const client = new Redis({
          host,
          port,
          password: password || undefined,
          lazyConnect: false,
          enableOfflineQueue: true,
          retryStrategy: (times) => Math.min(times * 1000, 3000),
        });

        client.on('error', (err) => {
          // Ghi nhận lỗi kết nối Redis mà không làm sập ứng dụng
        });

        return client;
      },
      inject: [ConfigService],
    },
    RedisService,
  ],
  exports: [REDIS_CLIENT, RedisService],
})
export class RedisModule {}
