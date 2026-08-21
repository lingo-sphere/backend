import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as amqp from 'amqplib';

@Injectable()
export class RabbitMQService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RabbitMQService.name);
  private connection: amqp.Connection | null = null;
  private channel: amqp.Channel | null = null;
  private reconnectDelay = 2000;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private readonly consumers = new Map<string, (data: any) => Promise<void>>();
  private readonly reconnectListeners: Array<() => void> = [];

  constructor(private readonly configService: ConfigService) {}

  async onModuleInit() {
    await this.connect();
  }

  async onModuleDestroy() {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    await this.channel?.close().catch(() => {});
    await this.connection?.close().catch(() => {});
  }

  onReconnect(callback: () => void) {
    this.reconnectListeners.push(callback);
  }

  private async connect(): Promise<amqp.Channel | null> {
    if (this.channel) return this.channel;

    try {
      const url = this.configService.getOrThrow<string>('rabbitmq.url');
      this.connection = await amqp.connect(url);
      this.channel = await this.connection.createChannel();
      this.reconnectDelay = 2000;
      this.logger.log('🐇 Đã kết nối thành công tới RabbitMQ Event Bus!');

      this.connection.on('error', () => this.handleDisconnect());
      this.connection.on('close', () => this.handleDisconnect());

      // Tự động khôi phục toàn bộ Consumer & kích hoạt Outbox bắn bù
      for (const [queue, handler] of this.consumers.entries()) {
        await this.bindConsumer(queue, handler);
      }
      this.reconnectListeners.forEach((cb) => cb());

      return this.channel;
    } catch {
      this.handleDisconnect();
      return null;
    }
  }

  private handleDisconnect() {
    this.connection = null;
    this.channel = null;

    if (!this.reconnectTimer) {
      const delay = this.reconnectDelay;
      this.reconnectDelay = Math.min(this.reconnectDelay * 2, 30000); // 2s -> 4s -> 8s -> ... -> 30s
      this.reconnectTimer = setTimeout(async () => {
        this.reconnectTimer = null;
        await this.connect();
      }, delay);
    }
  }

  async checkConnection(): Promise<boolean> {
    return !!(this.connection && this.channel);
  }

  async publish(queue: string, message: any, options?: amqp.Options.Publish): Promise<boolean> {
    try {
      const ch = this.channel || (await this.connect());
      if (!ch) return false;

      await ch.assertQueue(queue, { durable: true });
      return ch.sendToQueue(queue, Buffer.from(JSON.stringify(message)), { persistent: true, ...options });
    } catch {
      this.handleDisconnect();
      return false;
    }
  }

  async consume(queue: string, onMessage: (data: any) => Promise<void>): Promise<void> {
    this.consumers.set(queue, onMessage);
    await this.bindConsumer(queue, onMessage);
  }

  private async bindConsumer(queue: string, onMessage: (data: any) => Promise<void>) {
    try {
      const ch = this.channel || (await this.connect());
      if (!ch) return;

      await ch.assertQueue(queue, { durable: true });
      ch.consume(queue, async (msg) => {
        if (!msg) return;
        try {
          await onMessage(JSON.parse(msg.content.toString()));
          ch.ack(msg);
        } catch {
          ch.nack(msg, false, false);
        }
      });
      this.logger.log(`🎧 Đã đăng ký lắng nghe Queue: [${queue}]`);
    } catch {
      this.handleDisconnect();
    }
  }
}
