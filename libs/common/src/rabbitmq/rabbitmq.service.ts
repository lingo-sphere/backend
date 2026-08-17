import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as amqp from 'amqplib';

@Injectable()
export class RabbitMQService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RabbitMQService.name);
  private connection: amqp.Connection | null = null;
  private channel: amqp.Channel | null = null;

  constructor(private readonly configService: ConfigService) { }

  async onModuleInit() {
    await this.connect();
  }

  async onModuleDestroy() {
    await this.close();
  }

  private async connect() {
    try {
      const url = this.configService.get<string>('rabbitmq.url') || process.env.RABBITMQ_URL || 'amqp://localhost:5672';
      this.connection = await amqp.connect(url);
      this.channel = await this.connection.createChannel();
      this.logger.log(`RabbitMQ Service connected successfully`);
    } catch (error) {
      this.logger.warn(`RabbitMQ connection deferred (RabbitMQ Server may be offline): ${error.message}`);
    }
  }

  async checkConnection(): Promise<boolean> {
    return this.connection !== null && this.channel !== null;
  }

  async publish(queueName: string, message: any): Promise<boolean> {
    try {
      if (!this.channel) {
        await this.connect();
      }
      if (!this.channel) return false;

      await this.channel.assertQueue(queueName, { durable: true });
      const payload = Buffer.from(JSON.stringify(message));
      this.channel.sendToQueue(queueName, payload, { persistent: true });
      console.log(`📡 [RABBITMQ PUBLISH] 👉 Sent Event to Queue [${queueName}]:`, message);
      this.logger.log(`Published event to [${queueName}]`);
      return true;
    } catch (error) {
      this.logger.error(`Failed to publish message to [${queueName}]: ${error.message}`);
      return false;
    }
  }

  async consume(queueName: string, onMessage: (data: any) => Promise<void>): Promise<void> {
    try {
      if (!this.channel) {
        await this.connect();
      }
      if (!this.channel) return;

      await this.channel.assertQueue(queueName, { durable: true });
      console.log(`📥 [RABBITMQ CONSUME] 🎧 Listening on Queue [${queueName}]...`);
      this.logger.log(`Subscribed to queue [${queueName}]`);

      this.channel.consume(queueName, async (msg) => {
        if (msg !== null) {
          try {
            const content = JSON.parse(msg.content.toString());
            console.log(`⚡ [RABBITMQ EVENT RECEIVED] 📩 From Queue [${queueName}]:`, content);
            await onMessage(content);
            this.channel?.ack(msg);
          } catch (err) {
            this.logger.error(`Error processing message from [${queueName}]: ${err.message}`);
            this.channel?.nack(msg, false, false);
          }
        }
      });
    } catch (error) {
      this.logger.error(`Failed to consume queue [${queueName}]: ${error.message}`);
    }
  }

  private async close() {
    try {
      await this.channel?.close();
      await this.connection?.close();
    } catch (e) {
    }
  }
}
