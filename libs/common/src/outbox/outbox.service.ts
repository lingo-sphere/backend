// Service quản lý Transactional Outbox Pattern, điều phối xuất bản sự kiện và đối soát bù dữ liệu.

import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, FilterQuery, Model } from 'mongoose';
import { randomUUID } from 'crypto';
import {
  OutboxEvent,
  OutboxEventDocument,
  OutboxStatus,
} from '@libs/common/src/outbox/schemas/outbox-event.schema';
import { RabbitMQService } from '@libs/common/src/rabbitmq/rabbitmq.service';
import { BetterStackService } from '@libs/common/src/logger/better-stack.service';

@Injectable()
export class OutboxService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(OutboxService.name);
  private pollerTimer: NodeJS.Timeout | null = null;
  private reconcileTimer: NodeJS.Timeout | null = null;
  private isProcessing = false;

  constructor(
    @InjectModel(OutboxEvent.name)
    private readonly outboxModel: Model<OutboxEventDocument>,
    private readonly rabbitMQService: RabbitMQService,
    @Optional() private readonly betterStackService?: BetterStackService,
  ) {}

  onApplicationBootstrap() {
    this.rabbitMQService.onReconnect(async () => {
      this.logger.log('🐇 RabbitMQ đã kết nối lại -> Tự động khôi phục và bắn bù NGAY TỨC THÌ toàn bộ Outbox!');
      await this.reconcileFailedEvents(true);
      await this.processPendingEvents();
    });

    setTimeout(async () => {
      await this.reconcileFailedEvents(true);
      await this.processPendingEvents();
    }, 3000);

    this.pollerTimer = setInterval(() => this.processPendingEvents(), 30000);
    this.reconcileTimer = setInterval(() => this.reconcileFailedEvents(false), 60 * 60 * 1000);
  }

  onApplicationShutdown() {
    if (this.pollerTimer) clearTimeout(this.pollerTimer);
    if (this.reconcileTimer) clearTimeout(this.reconcileTimer);
  }

  async createEvent(
    queueName: string,
    eventType: string,
    payload: Record<string, unknown>,
    session?: ClientSession,
  ): Promise<OutboxEventDocument> {
    const eventId = typeof payload.event_id === 'string' && payload.event_id ? payload.event_id : randomUUID();
    const enrichedPayload: Record<string, unknown> = {
      ...payload,
      event_id: eventId,
      timestamp: typeof payload.timestamp === 'string' && payload.timestamp ? payload.timestamp : new Date().toISOString(),
    };

    const event = new this.outboxModel({
      event_id: eventId,
      queue_name: queueName,
      event_type: eventType,
      payload: enrichedPayload,
      status: OutboxStatus.PENDING,
      retry_count: 0,
      max_retries: 5,
    });

    await event.save(session ? { session } : undefined);
    setImmediate(() => this.processPendingEvents());
    return event;
  }

  async processPendingEvents(): Promise<void> {
    if (this.isProcessing) return;
    this.isProcessing = true;

    try {
      for (let count = 0; count < 50; count++) {
        const now = new Date(), token = randomUUID();
        const event = await this.outboxModel.findOneAndUpdate({
          retry_count: { $lt: 5 },
          $or: [
            { status: { $in: [OutboxStatus.PENDING, OutboxStatus.FAILED] }, $or: [{ next_attempt_at: null }, { next_attempt_at: { $lte: now } }] },
            { status: OutboxStatus.PROCESSING, $or: [{ lease_expires_at: { $lte: now } }, { lease_expires_at: null, updated_at: { $lte: new Date(Date.now() - 60000) } }] },
          ],
        }, { $set: { status: OutboxStatus.PROCESSING, processing_token: token, lease_expires_at: new Date(Date.now() + 30000) } }, { new: true, sort: { created_at: 1 } });
        if (!event) break;
        await this.dispatchEvent(event, token);
      }
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Lỗi không xác định';
      this.logger.error(`[Outbox] Lỗi quét sự kiện: ${msg}`);
    } finally {
      this.isProcessing = false;
    }
  }

  private async dispatchEvent(event: OutboxEventDocument, token: string): Promise<void> {
    const owned = { _id: event._id, status: OutboxStatus.PROCESSING, processing_token: token };
    const heartbeat = setInterval(() => { void this.outboxModel.updateOne(owned, { $set: { lease_expires_at: new Date(Date.now() + 30000) } }).catch(() => {}); }, 10000);
    try {
      const published = await this.rabbitMQService.publish(event.queue_name, event.payload);
      if (!published) throw new Error('RabbitMQ publish not confirmed');
      await this.outboxModel.updateOne(owned, { $set: { status: OutboxStatus.PROCESSED, processed_at: new Date() }, $unset: { processing_token: 1, lease_expires_at: 1, error_message: 1, next_attempt_at: 1 } });
    } catch (error) {
      const retries = event.retry_count + 1;
      await this.outboxModel.updateOne(owned, { $set: {
        status: retries >= event.max_retries ? OutboxStatus.FAILED : OutboxStatus.PENDING,
        retry_count: retries, error_message: error instanceof Error ? error.message : 'Publish failed',
        next_attempt_at: new Date(Date.now() + Math.min(30000, 2000 * Math.pow(2, retries - 1))),
      }, $unset: { processing_token: 1, lease_expires_at: 1 } });
      this.logger.warn(`Outbox delivery will retry after confirmed-publication failure: ${event.event_type}`);
    } finally { clearInterval(heartbeat); }
  }

  async reconcileFailedEvents(forceImmediate: boolean = false): Promise<void> {
    try {
      const filter: FilterQuery<OutboxEventDocument> = { status: OutboxStatus.FAILED };
      if (!forceImmediate) {
        filter.updated_at = { $lte: new Date(Date.now() - 10 * 60 * 1000) };
      }

      const result = await this.outboxModel.updateMany(filter, {
        $set: { status: OutboxStatus.PENDING, retry_count: 0 },
      });

      if (result.modifiedCount > 0) {
        this.logger.log(`[Outbox Reconciliation] 🔄 Đã hồi sinh ${result.modifiedCount} sự kiện FAILED để gửi bù!`);
        await this.processPendingEvents();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Lỗi không xác định';
      this.logger.warn(`[Outbox Reconciliation] Lỗi đối soát: ${msg}`);
    }
  }
}
