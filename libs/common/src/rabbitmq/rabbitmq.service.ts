/**
 * @file rabbitmq.service.ts
 * @description Service xử lý các logic nghiệp vụ chính cho dịch vụ rabbitmq
 */

import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as amqp from 'amqplib';

export type RabbitMQConsumerHandler<T = unknown> = (data: T) => Promise<void>;

@Injectable()
export class RabbitMQService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RabbitMQService.name);
  private connection: amqp.Connection | null = null;
  private channel: amqp.Channel | null = null;
  private reconnectDelay = 2000;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private retryCount = 0;
  private readonly MAX_FAST_RETRIES = 5;
  private readonly ONE_HOUR_MS = 60 * 60 * 1000;
  private readonly consumers = new Map<string, RabbitMQConsumerHandler<unknown>>();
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
      const url = this.configService.get<string>('rabbitmq.url') || this.configService.get<string>('RABBITMQ_URL') || process.env.RABBITMQ_URL;
      if (!url) {
        throw new Error('RABBITMQ_URL config is missing');
      }
      this.connection = await amqp.connect(url);
      this.channel = await this.connection.createChannel();
      this.reconnectDelay = 2000;
      this.retryCount = 0;
      this.logger.log('🐇 Đã kết nối thành công tới RabbitMQ Event Bus!');

      this.connection.on('error', (err) => {
        this.logger.warn(`⚠️ [RabbitMQ Error]: ${err?.message}`);
        this.handleDisconnect();
      });
      this.connection.on('close', () => {
        this.logger.warn('⚠️ [RabbitMQ Connection Closed]');
        this.handleDisconnect();
      });

      for (const [queue, handler] of this.consumers.entries()) {
        await this.bindConsumer(queue, handler);
      }
      this.reconnectListeners.forEach((cb) => cb());

      return this.channel;
    } catch (err: any) {
      this.logger.error(`❌ [RabbitMQ Connect Failed]: ${err?.message || err}`);
      this.handleDisconnect();
      return null;
    }
  }

  private handleDisconnect() {
    this.connection = null;
    this.channel = null;

    if (!this.reconnectTimer) {
      this.retryCount++;
      let delay = 0;

      if (this.retryCount <= this.MAX_FAST_RETRIES) {

        delay = this.reconnectDelay;
        this.reconnectDelay = this.reconnectDelay * 2;
        this.logger.warn(
          `⚠️ [RabbitMQ Reconnect] Lần ${this.retryCount}/${this.MAX_FAST_RETRIES}: Thử kết nối lại sau ${delay / 1000}s...`,
        );
      } else {

        delay = this.ONE_HOUR_MS;
        this.logger.error(
          `❌ [RabbitMQ Reconnect] Đã thử ${this.MAX_FAST_RETRIES} lần không thành công. Chuyển sang chế độ quét 1 tiếng (3600s) một lần!`,
        );
      }

      this.reconnectTimer = setTimeout(async () => {
        this.reconnectTimer = null;
        await this.connect();
      }, delay);
    }
  }

  async checkConnection(): Promise<boolean> {
    return !!(this.connection && this.channel);
  }

  async publish<T = unknown>(
    queueOrExchange: string,
    messageOrRoutingKey: T | string,
    messageOrOptions?: T | amqp.Options.Publish,
    options?: amqp.Options.Publish,
  ): Promise<boolean> {
    try {
      const ch = this.channel || (await this.connect());
      if (!ch) return false;

      const isTopicExchange =
        typeof messageOrRoutingKey === 'string' &&
        messageOrOptions !== undefined &&
        (typeof messageOrOptions === 'object' ||
          typeof messageOrOptions === 'number' ||
          typeof messageOrOptions === 'boolean');

      if (isTopicExchange) {
        const exchange = queueOrExchange;
        const routingKey = messageOrRoutingKey as string;
        const message = messageOrOptions as T;
        const opts = options;

        await ch.assertExchange(exchange, 'topic', { durable: true });
        return ch.publish(exchange, routingKey, Buffer.from(JSON.stringify(message)), {
          persistent: true,
          ...opts,
        });
      } else {
        const queue = queueOrExchange;
        const message = messageOrRoutingKey as T;
        const opts = messageOrOptions as amqp.Options.Publish | undefined;

        await ch.assertQueue(queue, { durable: true });
        return ch.sendToQueue(queue, Buffer.from(JSON.stringify(message)), {
          persistent: true,
          ...opts,
        });
      }
    } catch {
      this.handleDisconnect();
      return false;
    }
  }

  async consume<T = unknown>(queue: string, onMessage: RabbitMQConsumerHandler<T>): Promise<void> {
    const genericHandler = onMessage as RabbitMQConsumerHandler<unknown>;
    this.consumers.set(queue, genericHandler);
    await this.bindConsumer(queue, genericHandler);
  }

  private async bindConsumer(queue: string, onMessage: RabbitMQConsumerHandler<unknown>): Promise<void> {
    try {
      const ch = this.channel || (await this.connect());
      if (!ch) return;

      await ch.assertQueue(queue, { durable: true });
      await ch.consume(queue, async (msg) => {
        if (!msg) return;
        try {
          const parsed = JSON.parse(msg.content.toString()) as unknown;
          await onMessage(parsed);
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
