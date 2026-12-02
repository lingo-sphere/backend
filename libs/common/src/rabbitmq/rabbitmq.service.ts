// Service quản lý kết nối RabbitMQ, điều phối hàng đợi, xử lý thử lại và Dead Letter Queue.

import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as amqp from 'amqplib';

export type RabbitMQConsumerHandler<T = unknown> = (data: T) => Promise<void>;

@Injectable()
export class RabbitMQService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RabbitMQService.name);
  private connection: amqp.Connection | null = null;
  private channel: amqp.ConfirmChannel | null = null;
  private connectionAttempt?: Promise<amqp.ConfirmChannel | null>;
  private reconnectDelay = 2000;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private retryCount = 0;
  private stopping = false;
  private readonly MAX_RETRY_DELAY_MS = 30000;
  private readonly MAX_CONSUMER_RETRIES = 3;
  private readonly consumers = new Map<string, RabbitMQConsumerHandler<unknown>>();
  private readonly reconnectListeners: Array<() => void> = [];

  constructor(private readonly configService: ConfigService) {}

  async onModuleInit() {
    await this.connect();
  }

  async onModuleDestroy() {
    this.stopping = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    await this.channel?.close().catch(() => {});
    await this.connection?.close().catch(() => {});
  }

  onReconnect(callback: () => void) {
    this.reconnectListeners.push(callback);
  }

  private connect(): Promise<amqp.ConfirmChannel | null> {
    if (this.stopping) return Promise.resolve(null);
    if (this.channel) return Promise.resolve(this.channel);
    this.connectionAttempt ??= this.openConnection().finally(() => { this.connectionAttempt = undefined; });
    return this.connectionAttempt;
  }

  private async openConnection(): Promise<amqp.ConfirmChannel | null> {
    if (this.channel) return this.channel;

    try {
      const url = this.configService.getOrThrow<string>('rabbitmq.url');
      this.connection = await amqp.connect(url);
      this.channel = await this.connection.createConfirmChannel();
      await this.channel.prefetch(10);
      this.reconnectDelay = 2000;
      this.retryCount = 0;
      this.logger.log('🐇 Đã kết nối thành công tới RabbitMQ Event Bus!');

      const activeConnection = this.connection, activeChannel = this.channel;
      activeChannel.on('error', () => { if (this.channel === activeChannel) this.handleDisconnect(); });
      activeChannel.on('close', () => { if (this.channel === activeChannel) this.handleDisconnect(); });
      this.connection.on('error', (err) => {
        this.logger.warn(`⚠️ [RabbitMQ Error]: ${err?.message}`);
        if (this.connection === activeConnection) this.handleDisconnect();
      });
      this.connection.on('close', () => {
        this.logger.warn('⚠️ [RabbitMQ Connection Closed]');
        if (this.connection === activeConnection) this.handleDisconnect();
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
    if (this.stopping) return;
    const previousConnection = this.connection, previousChannel = this.channel;
    this.connection = null;
    this.channel = null;
    void previousChannel?.close().catch(() => {});
    void previousConnection?.close().catch(() => {});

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
        await this.confirm(callback => ch.publish(exchange, routingKey, Buffer.from(JSON.stringify(message)), { persistent: true, ...opts }, callback));
        return true;
      } else {
        const queue = queueOrExchange;
        const message = messageOrRoutingKey as T;
        const opts = messageOrOptions as amqp.Options.Publish | undefined;

        await ch.assertQueue(queue, { durable: true });
        await this.confirm(callback => ch.sendToQueue(queue, Buffer.from(JSON.stringify(message)), { persistent: true, ...opts }, callback));
        return true;
      }
    } catch {
      this.handleDisconnect();
      return false;
    }
  }

  private confirm(send: (callback: (error: unknown) => void) => unknown): Promise<void> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('RABBITMQ_CONFIRM_TIMEOUT')), 10000);
      try { send(error => { clearTimeout(timer); if (error) reject(error); else resolve(); }); }
      catch (error) { clearTimeout(timer); reject(error); }
    });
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

          try {
            if (currentRetry < this.MAX_CONSUMER_RETRIES) {
              const nextRetry = currentRetry + 1;
              const backoffMs = Math.min(this.MAX_RETRY_DELAY_MS, 2000 * Math.pow(2, currentRetry));
              const retryQueue = `${queue}.retry.${nextRetry}`;
              await ch.assertQueue(retryQueue, { durable: true, arguments: { 'x-message-ttl': backoffMs, 'x-dead-letter-exchange': '', 'x-dead-letter-routing-key': queue } });
              await this.confirm(callback => ch.sendToQueue(retryQueue, msg.content, { persistent: true, headers: { ...rawHeaders, 'x-retry-count': nextRetry, 'x-last-error': errorMsg } }, callback));
            } else {
              await this.confirm(callback => ch.sendToQueue(dlqQueue, msg.content, { persistent: true, headers: { ...rawHeaders, 'x-original-queue': queue, 'x-dead-letter-reason': errorMsg, 'x-final-retry-count': currentRetry } }, callback));
            }
            ch.ack(msg);
          } catch {
            // Keep the original delivery recoverable until the broker confirms its replacement.
            try { ch.nack(msg, false, true); } catch { this.handleDisconnect(); }
          }
        }
      });
      this.logger.log(`🎧 Đã đăng ký lắng nghe Queue: [${queue}] (DLQ: [${dlqQueue}])`);
    } catch {
      this.handleDisconnect();
    }
  }
}
