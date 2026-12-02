// Tác vụ CronJob chạy ngầm tự động quét và nộp các bài thi TOEIC đã hết hạn làm bài.

import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ExamAttemptService } from '@apps/exam-service/src/services/exam-attempt.service';

@Injectable()
export class ExamAutoSubmitCron {
  private readonly logger = new Logger(ExamAutoSubmitCron.name);

  constructor(private readonly examAttemptService: ExamAttemptService) {}

  @Cron('*/1 * * * *', { name: 'exam-auto-submit-cron' })
  async handleAutoSubmitExpiredExams() {
    try {
      await this.examAttemptService.autoSubmitExpiredAttempts();
    } catch (error) {
      this.logger.error('Lỗi khi tự động nộp bài thi TOEIC hết hạn:', error);
    }
  }

  @Cron('*/1 * * * *', { name: 'exam-mistake-sync-cron' })
  async handleExamMistakeSync() {
    try {
      await this.examAttemptService.syncPendingExamMistakes();
    } catch (error) {
      this.logger.error('Không thể đồng bộ câu sai bài thi TOEIC; sẽ thử lại.', error);
    }
  }
}
