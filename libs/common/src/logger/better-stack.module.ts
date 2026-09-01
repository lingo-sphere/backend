/**
 * @file better-stack.module.ts
 * @description Module cấu hình các thành phần (controllers, providers) cho better-stack
 */

import { Global, Module } from '@nestjs/common';
import { BetterStackService } from '@libs/common/src/logger/better-stack.service';

@Global()
@Module({
  providers: [BetterStackService],
  exports: [BetterStackService],
})
export class BetterStackModule {}
