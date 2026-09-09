/**
 * @file main.ts
 * @description Điểm khởi động dịch vụ progress-service
 */

import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { ProgressServiceModule } from '@apps/progress-service/src/progress-service.module';
import { PROGRESS_SERVICE_ENV, validateEnv } from '@libs/config/src/env.validator';

async function bootstrap() {
  validateEnv(PROGRESS_SERVICE_ENV);

  const app = await NestFactory.create(ProgressServiceModule);
  const config = app.get(ConfigService);
  const port = config.getOrThrow<number>('progress.port');
  const host = config.getOrThrow<string>('progress.host');
  await app.listen(port, host);
  console.log(`progress-service running on http://${host}:${port}`);
}
bootstrap();
