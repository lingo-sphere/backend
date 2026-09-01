/**
 * @file main.ts
 * @description Mã nguồn thành phần main.ts
 */

import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { ExamServiceModule } from '@apps/exam-service/src/exam-service.module';
import { EXAM_SERVICE_ENV, validateEnv } from '@libs/config/src/env.validator';

async function bootstrap() {
  validateEnv(EXAM_SERVICE_ENV);

  const app = await NestFactory.create(ExamServiceModule);
  const config = app.get(ConfigService);
  const port = config.get<number>('exam.port');
  const host = config.get<string>('exam.host');
  await app.listen(port, host);
  console.log(`exam-service running on http://${host}:${port}`);
}
bootstrap();
