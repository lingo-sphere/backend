import { Inject, Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as amqp from 'amqplib';
import { RABBITMQ_CHANNEL } from '@libs/common/src/rabbitmq/rabbitmq.module';

@Injectable()
export class RabbitMQService implements OnModuleDestroy {
  private connection: amqp.Connection | null = null;
  private channel: amqp.Channel | null = null;

  constructor(
    @Inject(RABBITMQ_CHANNEL) private readonly rabbitConnection: { connection: amqp.Connection | null; channel: amqp.Channel | null },
    private readonly configService: ConfigService,
  ) {
    this.connection = rabbitConnection.connection;
    this.channel = rabbitConnection.channel;
  }

  async onModuleDestroy() {
    await this.close();
  }

  private async ensureChannel(): Promise<amqp.Channel | null> {
    if (this.channel) return this.channel;
    try {
      const url = this.configService.get<string>('rabbitmq.url') || process.env.RABBITMQ_URL || 'amqp://localhost:5672';
      this.connection = await amqp.connect(url);
      this.channel = await this.connection.createChannel();
      return this.channel;
    } catch {
      return null;
    }
  }

  async checkConnection(): Promise<boolean> {
    return this.connection !== null && this.channel !== null;
  }

  async publish(queueName: string, message: any, options?: amqp.Options.Publish): Promise<boolean> {
    try {
      const ch = await this.ensureChannel();
      if (!ch) return false;

      await ch.assertQueue(queueName, { durable: true });
      const payload = Buffer.from(JSON.stringify(message));
      ch.sendToQueue(queueName, payload, { persistent: true, ...options });
      console.log(`📡 [RABBITMQ PUBLISH] 👉 Sent Event to Queue [${queueName}]:`, message);
      return true;
    } catch {
      return false;
    }
  }

  async consume(queueName: string, onMessage: (data: any) => Promise<void>): Promise<void> {
    try {
      const ch = await this.ensureChannel();
      if (!ch) return;

      await ch.assertQueue(queueName, { durable: true });
      console.log(`📥 [RABBITMQ CONSUME] 🎧 Listening on Queue [${queueName}]...`);

      ch.consume(queueName, async (msg) => {
        if (msg !== null) {
          try {
            const content = JSON.parse(msg.content.toString());
            console.log(`⚡ [RABBITMQ EVENT RECEIVED] 📩 From Queue [${queueName}]:`, content);
            await onMessage(content);
            ch.ack(msg);
          } catch {
            ch.nack(msg, false, false);
          }
        }
      });
    } catch {}
  }

  private async close() {
    try {
      await this.channel?.close();
      await this.connection?.close();
    } catch {}
  }
}
