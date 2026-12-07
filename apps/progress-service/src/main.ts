/**
 * @file main.ts
 * @description Điểm khởi động dịch vụ progress-service
 */

import { NestFactory } from '@nestjs/core';
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { json, urlencoded } from 'express';
import { ProgressServiceModule } from '@apps/progress-service/src/progress-service.module';
import { PROGRESS_SERVICE_ENV, validateEnv } from '@libs/config/src/env.validator';
import { AllExceptionsFilter, fixDnsForAtlas, BetterStackService } from '@libs/common/src';

// Fix DNS for MongoDB Atlas SRV connections
fixDnsForAtlas();

async function bootstrap() {
  validateEnv(PROGRESS_SERVICE_ENV);

  const app = await NestFactory.create(ProgressServiceModule);
  app.use(json({ limit: '50mb' }));
  app.use(urlencoded({ extended: true, limit: '50mb' }));
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    }),
  );
  const betterStack = app.get(BetterStackService);
  app.useGlobalFilters(new AllExceptionsFilter(betterStack));

  const config = app.get(ConfigService);
  const port = config.getOrThrow<number>('progress.port');
  const host = config.getOrThrow<string>('progress.host');
  await app.listen(port, host);
  const logger = new Logger('Bootstrap');
  logger.log(`progress-service running on http://${host}:${port}`);
}
bootstrap();
