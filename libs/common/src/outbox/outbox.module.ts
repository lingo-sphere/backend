// Module cấu hình các thành phần controllers và providers cho outbox.

import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { OutboxEvent, OutboxEventSchema } from '@libs/common/src/outbox/schemas/outbox-event.schema';
import { OutboxService } from '@libs/common/src/outbox/outbox.service';
import { RabbitMQModule } from '@libs/common/src/rabbitmq/rabbitmq.module';
import { BetterStackModule } from '@libs/common/src/logger/better-stack.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: OutboxEvent.name, schema: OutboxEventSchema },
    ]),
    RabbitMQModule,
    BetterStackModule,
  ],
  providers: [OutboxService],
  exports: [OutboxService, MongooseModule],
})
export class OutboxModule {}
