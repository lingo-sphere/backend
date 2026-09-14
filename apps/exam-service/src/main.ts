/**
 * @file main.ts
 * @description Điểm khởi động dịch vụ exam-service
 */

import { NestFactory } from '@nestjs/core';
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ExamServiceModule } from '@apps/exam-service/src/exam-service.module';
import { EXAM_SERVICE_ENV, validateEnv } from '@libs/config/src/env.validator';
import { AllExceptionsFilter, fixDnsForAtlas } from '@libs/common/src';

// Fix DNS for MongoDB Atlas SRV connections
fixDnsForAtlas();

async function bootstrap() {
  validateEnv(EXAM_SERVICE_ENV);

  const app = await NestFactory.create(ExamServiceModule);
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());

  const config = app.get(ConfigService);
  const port = config.getOrThrow<number>('exam.port');
  const host = config.getOrThrow<string>('exam.host');
  await app.listen(port, host);
  const logger = new Logger('Bootstrap');
  logger.log(`exam-service running on http://${host}:${port}`);
}
bootstrap();
