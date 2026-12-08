// Consumer lắng nghe sự kiện RabbitMQ phục vụ tự động cấp quyền học và đồng bộ dữ liệu khóa học.

import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { IdempotencyService, OutboxService, RabbitMQService } from '@libs/common/src';
import { EnrollmentService } from '@apps/course-service/src/services/enrollment.service';
import { CartService } from '@apps/course-service/src/services/cart.service';

export interface CourseOrderPaidEventData {
  event: 'ORDER_PAID';
  user_id: string;
  order_code: string;
  course_ids: string[];
  amount?: number;
  paid_at?: string;
}

export interface CourseVipActivatedEventData {
  event: 'VIP_ACTIVATED';
  user_id: string;
  subscription_id: string;
  expires_at: string;
}

@Injectable()
export class CourseEventConsumer implements OnModuleInit {
  private readonly logger = new Logger(CourseEventConsumer.name);

  constructor(
    private readonly rabbitMQService: RabbitMQService,
    private readonly idempotencyService: IdempotencyService,
    private readonly enrollmentService: EnrollmentService,
    private readonly cartService: CartService,
    private readonly outboxService: OutboxService,
  ) {}

  onModuleInit() {
    this.listenToCourseQueue();
  }

  private async listenToCourseQueue() {
    await this.rabbitMQService.consume<
      CourseOrderPaidEventData | CourseVipActivatedEventData
    >('course_queue', async (data) => {
      if (!data || !data.event) return;

      if (data.event === 'VIP_ACTIVATED') {
        if (
          new Date(data.expires_at).getTime() > Date.now() &&
          (await this.enrollmentService.checkVipStatus(data.user_id))
        ) {
          await this.cartService.clearCart(data.user_id);
        }
        return;
      }

      const deduplicationKey = data.order_code || `${data.event}:${data.user_id}`;
      const isAllowed = await this.idempotencyService.checkAndLock(`course_event:${deduplicationKey}`);
      if (!isAllowed) {
        this.logger.warn(`[Course Queue] Bỏ qua sự kiện trùng lặp: [${deduplicationKey}]`);
        return;
      }

      this.logger.log(`[Course Queue] Đang xử lý sự kiện: [${data.event}] cho User [${data.user_id}]`);

      if (data.event === 'ORDER_PAID' && Array.isArray(data.course_ids) && data.course_ids.length > 0) {
        for (const courseId of data.course_ids) {
          try {
            await this.enrollmentService.enrollCourseInternal(data.user_id, courseId);
            await this.cartService.removeFromCart(data.user_id, courseId).catch(() => null);
          } catch (err: unknown) {
            const errorMsg = err instanceof Error ? err.message : String(err);
            this.logger.error(`[Course Queue] Lỗi khi cấp quyền khóa học ${courseId} cho User ${data.user_id}: ${errorMsg}`);
          }
        }

        try {
          await this.outboxService.createEvent('progress_queue', 'COURSE_ENROLLED', {
            event: 'COURSE_ENROLLED',
            user_id: data.user_id,
            course_ids: data.course_ids,
            order_code: data.order_code,
            timestamp: new Date().toISOString(),
          });
        } catch (err: unknown) {
          const errorMsg = err instanceof Error ? err.message : String(err);
          this.logger.warn(`[Course Queue] Không thể phát sự kiện COURSE_ENROLLED sang progress_queue: ${errorMsg}`);
        }
      }
    });
  }
}
