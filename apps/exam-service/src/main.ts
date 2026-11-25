/**
 * @file main.ts
 * @description Điểm khởi động dịch vụ exam-service
 */

import { NestFactory } from '@nestjs/core';
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { getConnectionToken } from '@nestjs/mongoose';
import { Connection } from 'mongoose';
import { json, urlencoded } from 'express';
import { ExamServiceModule } from '@apps/exam-service/src/exam-service.module';
import { EXAM_SERVICE_ENV, validateEnv } from '@libs/config/src/env.validator';
import { AllExceptionsFilter, fixDnsForAtlas, BetterStackService } from '@libs/common/src';
import { createSlowRequestMonitor } from '@libs/common/src/utils/slow-request-monitor.util';
import { attachMongoPoolMonitor } from '@libs/common/src/utils/mongo-pool-monitor.util';

// Fix DNS for MongoDB Atlas SRV connections
if (typeof fixDnsForAtlas === 'function') {
  fixDnsForAtlas();
}

async function bootstrap() {
  validateEnv(EXAM_SERVICE_ENV);

  const app = await NestFactory.create(ExamServiceModule);
  app.use(createSlowRequestMonitor('exam-service'));
  app.use(json({ limit: '50mb' }));
  app.use(urlencoded({ limit: '50mb', extended: true }));
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    }),
  );
  const betterStack = app.get(BetterStackService);
  app.useGlobalFilters(new AllExceptionsFilter(betterStack));
  attachMongoPoolMonitor(app.get<Connection>(getConnectionToken()), 'exam-service');

  const config = app.get(ConfigService);
  const port = config.getOrThrow<number>('exam.port');
  const host = config.getOrThrow<string>('exam.host');
  await app.listen(port, host);
  if (process.send) process.send('ready');
  const logger = new Logger('Bootstrap');
  logger.log(`exam-service running on http://${host}:${port}`);
}
bootstrap();
