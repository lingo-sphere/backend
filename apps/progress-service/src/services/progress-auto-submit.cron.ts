// Tác vụ CronJob chạy ngầm tự động quét và nộp các bài thi khóa học (Challenge, Post-mini, Final Test) đã hết hạn.

import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { AssessmentProgressService } from '@apps/progress-service/src/services/assessment-progress.service';

@Injectable()
export class ProgressAutoSubmitCron {
  private readonly logger = new Logger(ProgressAutoSubmitCron.name);

  constructor(private readonly assessmentProgressService: AssessmentProgressService) {}

  @Cron('*/1 * * * *', { name: 'course-test-auto-submit-cron' })
  async handleAutoSubmitExpiredCourseTests() {
    try {
      await this.assessmentProgressService.autoSubmitExpiredSessions();
      await this.assessmentProgressService.finalizeWaitingSessions();
      await this.assessmentProgressService.notifyReadyResults();
    } catch (error) {
      this.logger.error('Lỗi khi tự động nộp bài thi khóa học hết hạn:', error);
    }
  }

  @Cron('*/1 * * * *', { name: 'course-mistakes-sync-cron' })
  async handleCourseMistakeSync() {
    try {
      await this.assessmentProgressService.syncPendingCourseMistakes();
    } catch (error) {
      this.logger.error('Không thể đồng bộ câu sai khóa học; sẽ thử lại.', error);
    }
  }

}
