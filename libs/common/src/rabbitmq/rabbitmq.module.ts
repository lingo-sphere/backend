import { Global, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import * as amqp from 'amqplib';
import { RabbitMQService } from '@libs/common/src/rabbitmq/rabbitmq.service';

export const RABBITMQ_CHANNEL = 'RABBITMQ_CHANNEL';

@Global()
@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: RABBITMQ_CHANNEL,
      useFactory: async (configService: ConfigService) => {
        try {
          const url = configService.get<string>('rabbitmq.url') || process.env.RABBITMQ_URL || 'amqp://localhost:5672';
          const connection = await amqp.connect(url);
          const channel = await connection.createChannel();
          return { connection, channel };
        } catch {
          return { connection: null, channel: null };
        }
      },
      inject: [ConfigService],
    },
    RabbitMQService,
  ],
  exports: [RABBITMQ_CHANNEL, RabbitMQService],
})
export class RabbitMQModule {}
