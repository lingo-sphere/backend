// Consumer lắng nghe các sự kiện RabbitMQ trong hàng đợi progress_queue để đồng bộ tiến độ học tập.

import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { IdempotencyService, RabbitMQService } from '@libs/common/src';
import { CourseProgressService } from '@apps/progress-service/src/services/course-progress.service';

export interface ProgressEventPayload {
  event: string;
  user_id?: string;
  course_id?: string;
  course_ids?: string[];
  lesson_id?: string;
  module_id?: string;
  remaining_lessons_count?: number;
  score?: number;
  time_spent_seconds?: number;
  is_completed?: boolean;
  enrolled_at?: string;
}

@Injectable()
export class ProgressEventConsumer implements OnModuleInit {
  private readonly logger = new Logger(ProgressEventConsumer.name);

  constructor(
    private readonly rabbitMQService: RabbitMQService,
    private readonly idempotencyService: IdempotencyService,
    private readonly courseProgressService: CourseProgressService,
  ) {}

  onModuleInit() {
    this.listenToProgressQueue();
  }

  private async listenToProgressQueue() {
    await this.rabbitMQService.consume<ProgressEventPayload>('progress_queue', async (data) => {
      if (!data || !data.event) return;

      const deduplicationKey = `prog_evt:${data.event}:${data.user_id || 'sys'}:${data.course_id || ''}:${data.lesson_id || data.module_id || Date.now()}`;
      const isAllowed = await this.idempotencyService.checkAndLock(deduplicationKey);
      if (!isAllowed) {
        this.logger.warn(`[Progress Queue] Bỏ qua sự kiện trùng lặp: [${deduplicationKey}]`);
        return;
      }

      this.logger.log(`[Progress Queue] Đang xử lý sự kiện: [${data.event}]`);

      try {
        if (data.event === 'COURSE_ENROLLED' && data.user_id) {
          const targetCourseIds = Array.from(
            new Set([
              ...(data.course_id ? [data.course_id] : []),
              ...(Array.isArray(data.course_ids) ? data.course_ids : []),
            ].filter(Boolean)),
          );
          for (const targetCourseId of targetCourseIds) {
            await this.courseProgressService.initializeCourseProgress(data.user_id, targetCourseId);
          }
        } else if (data.event === 'LESSON_COMPLETED' && data.user_id && data.course_id && data.lesson_id) {
          await this.courseProgressService.completeLesson(data.user_id, {
            course_id: data.course_id,
            lesson_id: data.lesson_id,
            time_spent_seconds: data.time_spent_seconds || 0,
            score: data.score || 100,
          });
        } else if ((data.event === 'LESSON_DELETED' || data.event === 'MODULE_DELETED') && data.course_id) {
          await this.courseProgressService.handleLessonDeleted(data.course_id, data.remaining_lessons_count);
        }
      } catch (err: unknown) {
        const errorMsg = err instanceof Error ? err.message : String(err);
        this.logger.error(`[Progress Queue] Lỗi xử lý sự kiện [${data.event}]: ${errorMsg}`);
      }
    });
  }
}
