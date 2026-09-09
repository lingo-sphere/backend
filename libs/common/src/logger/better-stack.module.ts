/**
 * @file better-stack.module.ts
 * @description Module cấu hình các thành phần (controllers, providers) cho better-stack
 */

import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { BetterStackService } from '@libs/common/src/logger/better-stack.service';

@Global()
@Module({
  imports: [ConfigModule],
  providers: [BetterStackService],
  exports: [BetterStackService],
})
export class BetterStackModule {}
