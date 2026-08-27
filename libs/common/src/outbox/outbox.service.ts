import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, FilterQuery, Model } from 'mongoose';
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
    // ⚡ 1. KÍCH HOẠT TỨC THÌ: Khi RabbitMQ vừa sống lại -> Khôi phục và bắn bù NGAY TỨC THÌ!
    this.rabbitMQService.onReconnect(async () => {
      this.logger.log('🐇 RabbitMQ đã kết nối lại -> Tự động khôi phục và bắn bù NGAY TỨC THÌ toàn bộ Outbox!');
      await this.reconcileFailedEvents(true);
      await this.processPendingEvents();
    });

    // 🚀 Khi ứng dụng vừa khởi động: Tự động hồi sinh các sự kiện FAILED từ phiên trước để bắn bù ngay!
    setTimeout(async () => {
      await this.reconcileFailedEvents(true);
      await this.processPendingEvents();
    }, 3000);

    // 🛡️ 2. VÒNG QUÉT BẢO HIỂM (30s / lần) & ĐỐI SOÁT CỨU HỘ (60 phút / lần)
    this.pollerTimer = setInterval(() => this.processPendingEvents(), 30000);
    this.reconcileTimer = setInterval(() => this.reconcileFailedEvents(false), 60 * 60 * 1000);
  }

  onApplicationShutdown() {
    if (this.pollerTimer) clearTimeout(this.pollerTimer);
    if (this.reconcileTimer) clearTimeout(this.reconcileTimer);
  }

  /**
   * Lưu sự kiện vào Outbox và kích hoạt bắn ngay lập tức trong microsecond
   */
  async createEvent(
    queueName: string,
    eventType: string,
    payload: Record<string, unknown>,
    session?: ClientSession,
  ): Promise<OutboxEventDocument> {
    const event = new this.outboxModel({
      queue_name: queueName,
      event_type: eventType,
      payload,
      status: OutboxStatus.PENDING,
      retry_count: 0,
      max_retries: 5,
    });

    await event.save(session ? { session } : undefined);
    setImmediate(() => this.processPendingEvents());
    return event;
  }

  /**
   * Quét và gửi các sự kiện PENDING / FAILED còn hạn retry sang RabbitMQ
   */
  async processPendingEvents(): Promise<void> {
    if (this.isProcessing) return;
    this.isProcessing = true;

    try {
      const pendingEvents = await this.outboxModel
        .find({
          status: { $in: [OutboxStatus.PENDING, OutboxStatus.FAILED] },
          retry_count: { $lt: 5 },
        })
        .sort({ created_at: 1 })
        .limit(50)
        .exec();

      for (const event of pendingEvents) {
        await this.dispatchEvent(event);
      }
    } catch (error: unknown) {
      const msg = (error as Error)?.message || 'Lỗi không xác định';
      this.logger.error(`[Outbox] Lỗi quét sự kiện: ${msg}`);
    } finally {
      this.isProcessing = false;
    }
  }

  /**
   * Xử lý gửi 1 sự kiện đơn lẻ
   */
  private async dispatchEvent(event: OutboxEventDocument): Promise<void> {
    try {
      event.status = OutboxStatus.PROCESSING;
      await event.save();

      const published = await this.rabbitMQService.publish(event.queue_name, event.payload);
      if (!published) throw new Error('RabbitMQ publish failed');

      event.status = OutboxStatus.PROCESSED;
      event.processed_at = new Date();
      event.error_message = undefined;
      await event.save();

      this.logger.log(`[Outbox ➔ RabbitMQ] ✅ Gửi thành công: [${event.event_type}] ➔ [${event.queue_name}]`);
    } catch (err: unknown) {
      const msg = (err as Error)?.message || 'Unknown RabbitMQ error';
      await this.handleDispatchError(event, msg);
    }
  }

  /**
   * Xử lý khi gửi sự kiện thất bại (Lớp 3: Bắn Dead-Letter Alert lên Cloud)
   */
  private async handleDispatchError(event: OutboxEventDocument, errorMsg: string): Promise<void> {
    event.retry_count += 1;
    event.error_message = errorMsg;
    const isDead = event.retry_count >= event.max_retries;
    event.status = isDead ? OutboxStatus.FAILED : OutboxStatus.PENDING;
    await event.save();

    if (isDead) {
      this.logger.error(`[Outbox DEAD-LETTER] 🚨 Sự kiện [${event.event_type}] THẤT BẠI sau ${event.max_retries} lần thử!`);
      this.betterStackService?.sendLog({
        level: 'error',
        message: `🚨 [OUTBOX DEAD-LETTER] Sự kiện [${event.event_type}] thất bại sau ${event.max_retries} lần thử! Queue: [${event.queue_name}]. Lỗi: ${errorMsg}`,
        service: 'outbox-processor',
        context: { event_type: event.event_type, queue: event.queue_name, retries: event.retry_count, error: errorMsg, payload: event.payload },
      });
    } else {
      this.logger.warn(`[Outbox ➔ RabbitMQ] ⚠️ Thử lại ${event.retry_count}/${event.max_retries} cho [${event.event_type}]: ${errorMsg}`);
    }
  }

  /**
   * LỚP 2: Tự động đối soát và hồi sinh các sự kiện FAILED
   */
  async reconcileFailedEvents(forceImmediate: boolean = false): Promise<void> {
    try {
      const filter: FilterQuery<OutboxEventDocument> = { status: OutboxStatus.FAILED };
      if (!forceImmediate) {
        filter.updated_at = { $lte: new Date(Date.now() - 10 * 60 * 1000) }; // Đã fail > 10 phút
      }

      const result = await this.outboxModel.updateMany(filter, {
        $set: { status: OutboxStatus.PENDING, retry_count: 0 },
      });

      if (result.modifiedCount > 0) {
        this.logger.log(`[Outbox Reconciliation] 🔄 Đã hồi sinh ${result.modifiedCount} sự kiện FAILED để gửi bù!`);
        await this.processPendingEvents();
      }
    } catch (err: unknown) {
      const msg = (err as Error)?.message || 'Lỗi không xác định';
      this.logger.warn(`[Outbox Reconciliation] Lỗi đối soát: ${msg}`);
    }
  }
}
