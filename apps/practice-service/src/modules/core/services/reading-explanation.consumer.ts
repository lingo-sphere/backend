import { Injectable, Logger, NotFoundException, OnModuleInit, OnApplicationShutdown } from '@nestjs/common';
import { RabbitMQService } from '@libs/common/src';
import { ReadingExplanationService } from './reading-explanation.service';

@Injectable()
export class ReadingExplanationConsumer implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(ReadingExplanationConsumer.name);
  private timer?: ReturnType<typeof setInterval>;
  private startupTimer?: ReturnType<typeof setTimeout>;
  constructor(private readonly rabbit: RabbitMQService, private readonly explanations: ReadingExplanationService) {}
  async onModuleInit() {
    this.startupTimer = setTimeout(() => { void this.explanations.recoverStale().catch(() => {}); }, 5000);
    this.startupTimer.unref();
    this.timer = setInterval(() => { void this.explanations.recoverStale().catch(() => {}); }, 60000);
    this.timer.unref();
    await this.rabbit.consume<{ explanation_id?: string; user_id: string; attempt_id: string }>('ai_reading_explanation', async job => {
      if (!job?.user_id || !/^[a-f\d]{24}$/i.test(job.attempt_id) || (job.explanation_id && !/^[a-f\d]{24}$/i.test(job.explanation_id))) return;
      try {
        await this.explanations.process(job);
      } catch (error) {
        // A missing owned attempt cannot be restored by retrying this job.
        // Let transient infrastructure errors reach RabbitMQ's retry handler.
        if (!(error instanceof NotFoundException)) throw error;
        this.logger.warn(`Skipping reading explanation job: attempt ${job.attempt_id} is no longer available to its owner`);
      }
    });
  }
  onApplicationShutdown() {
    if (this.startupTimer) clearTimeout(this.startupTimer);
    if (this.timer) clearInterval(this.timer);
  }
}
