/**
 * @file rabbitmq.module.ts
 * @description Module cấu hình các thành phần (controllers, providers) cho rabbitmq
 */

import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { RabbitMQService } from '@libs/common/src/rabbitmq/rabbitmq.service';

@Global()
@Module({
  imports: [ConfigModule],
  providers: [RabbitMQService],
  exports: [RabbitMQService],
})
export class RabbitMQModule {}
