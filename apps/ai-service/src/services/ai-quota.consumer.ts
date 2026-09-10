// Consumer lắng nghe sự kiện cập nhật gói cước từ RabbitMQ để đồng bộ hạn mức AI cho người dùng.

import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { IdempotencyService, RabbitMQService } from '@libs/common/src';
import { AiQuotaService } from '@apps/ai-service/src/services/ai-quota.service';

export interface SubscriptionUpdatedEventData {
  event: string;
  event_id?: string;
  user_id: string;
  plan_slug: string;
  is_premium: boolean;
  expires_at?: string;
  timestamp?: string;
}

@Injectable()
export class AiQuotaConsumer implements OnModuleInit {
  private readonly logger = new Logger(AiQuotaConsumer.name);

  constructor(
    private readonly rabbitMQService: RabbitMQService,
    private readonly aiQuotaService: AiQuotaService,
    private readonly idempotencyService: IdempotencyService,
  ) {}

  onModuleInit() {
    this.listenToAiQuotaQueue();
  }

  private async listenToAiQuotaQueue() {
    await this.rabbitMQService.consume<SubscriptionUpdatedEventData>('ai_quota_queue', async (data) => {
      if (!data || !data.user_id) return;

      const eventKey = data.event_id || `ai_quota:${data.user_id}:${data.plan_slug || 'premium'}:${data.timestamp || 'now'}`;
      const isAllowed = await this.idempotencyService.checkAndLock(eventKey);
      if (!isAllowed) {
        this.logger.warn(`[AI Quota Queue] Bỏ qua sự kiện trùng lặp: [${eventKey}]`);
        return;
      }

      try {
        this.logger.log(`📥 [AI Quota Queue] Nhận sự kiện [${data.event}] cho User: [${data.user_id}], Plan: [${data.plan_slug}]`);
        await this.aiQuotaService.syncSubscriptionQuota({
          user_id: data.user_id,
          plan_slug: data.plan_slug,
          is_premium: Boolean(data.is_premium),
          expires_at: data.expires_at,
        });
        await this.idempotencyService.markSuccess(eventKey);
      } catch (err: unknown) {
        await this.idempotencyService.unlock(eventKey);
        const msg = err instanceof Error ? err.message : 'Lỗi không xác định';
        this.logger.error(`[AI Quota Queue] Lỗi khi xử lý sự kiện cho User [${data.user_id}]: ${msg}`);
        throw err;
      }
    });
  }
}
