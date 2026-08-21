import { Global, Module } from '@nestjs/common';
import { BetterStackService } from './better-stack.service';

@Global()
@Module({
  providers: [BetterStackService],
  exports: [BetterStackService],
})
export class BetterStackModule {}
