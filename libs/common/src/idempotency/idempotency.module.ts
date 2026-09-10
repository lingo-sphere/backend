// Module cung cấp IdempotencyService cho việc kiểm soát trùng lặp sự kiện.

import { Global, Module } from '@nestjs/common';
import { RedisModule } from '@libs/common/src/redis/redis.module';
import { IdempotencyService } from '@libs/common/src/idempotency/idempotency.service';

@Global()
@Module({
  imports: [RedisModule],
  providers: [IdempotencyService],
  exports: [IdempotencyService],
})
export class IdempotencyModule {}
