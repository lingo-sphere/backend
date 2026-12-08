// Consumer lắng nghe sự kiện chốt điểm từ giáo viên (Practice & Course) qua RabbitMQ
// để tự động cập nhật mốc hiệu chuẩn (calibration_anchors) và làm mới cache Redis cho AI.

import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { IdempotencyService } from '@libs/common/src/idempotency/idempotency.service';
import { RabbitMQService } from '@libs/common/src/rabbitmq/rabbitmq.service';
import {
  AI_CALIBRATION_ANCHOR_EVENT,
  AI_CALIBRATION_ANCHOR_QUEUE,
  TeacherCalibrationAnchorEvent,
} from '@libs/common/src/utils/calibration-anchor.util';
import { CalibrationAnchorService } from './calibration-anchor.service';

@Injectable()
export class CalibrationAnchorConsumer implements OnModuleInit {
  private readonly logger = new Logger(CalibrationAnchorConsumer.name);

  constructor(
    private readonly rabbitMQService: RabbitMQService,
    private readonly calibrationAnchorService: CalibrationAnchorService,
    private readonly idempotencyService: IdempotencyService,
  ) {}

  onModuleInit() {
    void this.listenToCalibrationAnchorQueue();
  }

  private async listenToCalibrationAnchorQueue() {
    await this.rabbitMQService.consume<TeacherCalibrationAnchorEvent>(
      AI_CALIBRATION_ANCHOR_QUEUE,
      async (data) => {
        if (!data || data.event !== AI_CALIBRATION_ANCHOR_EVENT || !data.anchor?.source_submission_id) {
          return;
        }

        const eventKey =
          data.event_id ||
          `calibration_anchor:${data.source_service || 'UNKNOWN'}:${data.anchor.skill}:${data.anchor.source_submission_id}`;
        const isAllowed = await this.idempotencyService.checkAndLock(eventKey);
        if (!isAllowed) {
          this.logger.warn(`[Calibration Anchor Queue] Bỏ qua sự kiện trùng lặp: [${eventKey}]`);
          return;
        }

        try {
          const result = await this.calibrationAnchorService.upsertAnchor(data.anchor);
          await this.idempotencyService.markSuccess(eventKey);
          if (result.upserted) {
            this.logger.log(
              `[Calibration Anchor Queue] Đã đồng bộ anchor [${data.source_service}] ${data.anchor.skill}/${data.anchor.exercise_type} (${data.anchor.score_band}=${data.anchor.overall_score}) từ bài ${data.anchor.source_submission_id}`,
            );
          }
        } catch (err: unknown) {
          await this.idempotencyService.unlock(eventKey);
          const msg = err instanceof Error ? err.message : 'Lỗi không xác định';
          this.logger.error(
            `[Calibration Anchor Queue] Lỗi đồng bộ anchor [${data.anchor.source_submission_id}]: ${msg}`,
          );
          throw err;
        }
      },
    );
  }
}
