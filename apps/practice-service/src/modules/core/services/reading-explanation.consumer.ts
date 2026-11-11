import { Injectable, OnModuleInit, OnApplicationShutdown } from '@nestjs/common';
import { RabbitMQService } from '@libs/common/src';
import { ReadingExplanationService } from './reading-explanation.service';

@Injectable()
export class ReadingExplanationConsumer implements OnModuleInit, OnApplicationShutdown {
  private timer?: ReturnType<typeof setInterval>;
  constructor(private readonly rabbit: RabbitMQService, private readonly explanations: ReadingExplanationService) {}
  async onModuleInit() {
    this.timer = setInterval(() => { void this.explanations.recoverStale().catch(() => {}); }, 60000);
    this.timer.unref();
    await this.rabbit.consume<{ explanation_id?: string; user_id: string; attempt_id: string }>('ai_reading_explanation', async job => {
      if (!job?.user_id || !/^[a-f\d]{24}$/i.test(job.attempt_id) || (job.explanation_id && !/^[a-f\d]{24}$/i.test(job.explanation_id))) return;
      await this.explanations.process(job);
    });
  }
  onApplicationShutdown() { if (this.timer) clearInterval(this.timer); }
}
