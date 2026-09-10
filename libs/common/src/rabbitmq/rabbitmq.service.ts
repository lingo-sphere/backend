// Service quản lý kết nối RabbitMQ, điều phối hàng đợi, xử lý thử lại và Dead Letter Queue.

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
  private readonly MAX_RETRY_DELAY_MS = 30000;
  private readonly MAX_CONSUMER_RETRIES = 3;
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
      const url = this.configService.getOrThrow<string>('rabbitmq.url');
      this.connection = await amqp.connect(url);
      this.channel = await this.connection.createChannel();
      await this.channel.prefetch(10);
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
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error(`❌ [RabbitMQ Connect Failed]: ${msg}`);
      this.handleDisconnect();
      return null;
    }
  }

  private handleDisconnect() {
    this.connection = null;
    this.channel = null;

    if (!this.reconnectTimer) {
      this.retryCount++;
      const delay = Math.min(this.MAX_RETRY_DELAY_MS, this.reconnectDelay * Math.pow(1.5, Math.min(this.retryCount, 8)));
      this.logger.warn(`⚠️ [RabbitMQ Reconnect] Lần ${this.retryCount}: Thử kết nối lại sau ${Math.round(delay / 1000)}s...`);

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
      const dlqQueue = `${queue}.dlq`;
      await ch.assertQueue(dlqQueue, { durable: true });

      await ch.consume(queue, async (msg) => {
        if (!msg) return;
        const rawHeaders = (msg.properties?.headers || {}) as Record<string, unknown>;
        const currentRetry = typeof rawHeaders['x-retry-count'] === 'number' ? rawHeaders['x-retry-count'] : 0;

        try {
          const parsed = JSON.parse(msg.content.toString()) as unknown;
          await onMessage(parsed);
          ch.ack(msg);
        } catch (consumerErr: unknown) {
          const errorMsg = consumerErr instanceof Error ? consumerErr.message : 'Lỗi xử lý consumer không xác định';
          this.logger.error(`[RabbitMQ Consumer Error] Queue: [${queue}] - Lỗi: ${errorMsg}`);

          if (currentRetry < this.MAX_CONSUMER_RETRIES) {
            const nextRetry = currentRetry + 1;
            const backoffMs = Math.min(this.MAX_RETRY_DELAY_MS, 2000 * Math.pow(2, currentRetry));
            this.logger.warn(`[RabbitMQ Retry] Thử lại tin nhắn Queue [${queue}] (${nextRetry}/${this.MAX_CONSUMER_RETRIES}) sau ${backoffMs / 1000}s`);

            setTimeout(async () => {
              try {
                const parsedContent = JSON.parse(msg.content.toString()) as unknown;
                await this.publish(queue, parsedContent, {
                  headers: {
                    ...rawHeaders,
                    'x-retry-count': nextRetry,
                    'x-last-error': errorMsg,
                  },
                  persistent: true,
                });
              } catch (retryErr: unknown) {
                const retryMsg = retryErr instanceof Error ? retryErr.message : 'Lỗi publish retry';
                this.logger.error(`[RabbitMQ Retry Error] Không thể re-publish: ${retryMsg}`);
              }
            }, backoffMs);

            ch.ack(msg);
          } else {
            this.logger.error(`[RabbitMQ DLQ] 🚨 Tin nhắn vượt quá ${this.MAX_CONSUMER_RETRIES} lần thử lại! Đẩy vào Dead Letter Queue [${dlqQueue}]`);
            try {
              ch.sendToQueue(dlqQueue, msg.content, {
                persistent: true,
                headers: {
                  ...rawHeaders,
                  'x-original-queue': queue,
                  'x-dead-letter-reason': errorMsg,
                  'x-dead-letter-timestamp': new Date().toISOString(),
                  'x-final-retry-count': currentRetry,
                },
              });
            } catch (dlqErr: unknown) {
              const dlqErrMsg = dlqErr instanceof Error ? dlqErr.message : 'Lỗi gửi DLQ';
              this.logger.error(`[RabbitMQ DLQ Error] Không thể lưu vào DLQ: ${dlqErrMsg}`);
            }
            ch.ack(msg);
          }
        }
      });
      this.logger.log(`🎧 Đã đăng ký lắng nghe Queue: [${queue}] (DLQ: [${dlqQueue}])`);
    } catch {
      this.handleDisconnect();
    }
  }
}
