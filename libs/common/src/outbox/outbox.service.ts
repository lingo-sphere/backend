import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model } from 'mongoose';
import {
  OutboxEvent,
  OutboxEventDocument,
  OutboxStatus,
} from './schemas/outbox-event.schema';
import { RabbitMQService } from '../rabbitmq/rabbitmq.service';

@Injectable()
export class OutboxService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(OutboxService.name);
  private pollerInterval: NodeJS.Timeout | null = null;
  private isProcessing = false;

  constructor(
    @InjectModel(OutboxEvent.name)
    private readonly outboxModel: Model<OutboxEventDocument>,
    private readonly rabbitMQService: RabbitMQService,
  ) {}

  onApplicationBootstrap() {
    // ⚡ 1. SỰ KIỆN KÍCH HOẠT TỨC THÌ: Khi RabbitMQ vừa sống lại -> Bắn bù ngay lập tức!
    this.rabbitMQService.onReconnect(() => {
      this.logger.log('🐇 RabbitMQ đã kết nối lại -> Tự động kích hoạt bắn bù Outbox ngay lập tức!');
      this.processPendingEvents();
    });

    // 🛡️ 2. VÒNG QUÉT BẢO HIỂM SIÊU NHẸ (30 giây / lần thay vì 2.5 giây)
    this.pollerInterval = setInterval(() => {
      this.processPendingEvents();
    }, 30000);
  }

  onApplicationShutdown() {
    if (this.pollerInterval) {
      clearInterval(this.pollerInterval);
      this.pollerInterval = null;
    }
  }

  /**
   * Lưu sự kiện vào bảng Outbox và bắn ngay lập tức trong 0.001s
   */
  async createEvent(
    queueName: string,
    eventType: string,
    payload: Record<string, any>,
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

    if (session) {
      await event.save({ session });
    } else {
      await event.save();
    }

    // 🚀 Bắn ngay lập tức trong microsecond tiếp theo, không cần đợi vòng lặp!
    setImmediate(() => this.processPendingEvents());

    return event;
  }

  /**
   * Quét và bắn các sự kiện PENDING sang RabbitMQ
   */
  async processPendingEvents(): Promise<void> {
    if (this.isProcessing) return;
    this.isProcessing = true;

    try {
      // Lấy tối đa 50 sự kiện PENDING hoặc FAILED còn hạn retry
      const pendingEvents = await this.outboxModel
        .find({
          status: { $in: [OutboxStatus.PENDING, OutboxStatus.FAILED] },
          retry_count: { $lt: 5 },
        })
        .sort({ created_at: 1 })
        .limit(50)
        .exec();

      if (pendingEvents.length === 0) return;

      for (const event of pendingEvents) {
        try {
          event.status = OutboxStatus.PROCESSING;
          await event.save();

          const published = await this.rabbitMQService.publish(
            event.queue_name,
            event.payload,
          );

          if (published) {
            event.status = OutboxStatus.PROCESSED;
            event.processed_at = new Date();
            event.error_message = undefined;
            await event.save();
            this.logger.log(
              `[Outbox ➔ RabbitMQ] ✅ Bắn thành công sự kiện [${event.event_type}] vào [${event.queue_name}]`,
            );
          } else {
            throw new Error('RabbitMQ publish returned false');
          }
        } catch (err: any) {
          event.retry_count += 1;
          event.error_message = err?.message || 'Lỗi không xác định khi gửi qua RabbitMQ';
          event.status =
            event.retry_count >= event.max_retries
              ? OutboxStatus.FAILED
              : OutboxStatus.PENDING;
          await event.save();

          this.logger.warn(
            `[Outbox ➔ RabbitMQ] ⚠️ Thử lại lần ${event.retry_count}/${event.max_retries} cho sự kiện [${event.event_type}]: ${event.error_message}`,
          );
        }
      }
    } catch (error: any) {
      this.logger.error(`[Outbox] Lỗi trong quá trình quét Outbox: ${error?.message}`);
    } finally {
      this.isProcessing = false;
    }
  }
}
