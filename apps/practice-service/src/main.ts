import { validationException } from '@libs/common/src/utils/validation-error.util';
/**
 * @file main.ts
 * @description Điểm khởi động dịch vụ practice-service
 */

import { NestFactory } from '@nestjs/core';
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { json, urlencoded } from 'express';
import { PracticeServiceModule } from './practice-service.module';
import { PRACTICE_SERVICE_ENV, validateEnv } from '@libs/config/src/env.validator';
import { AllExceptionsFilter, fixDnsForAtlas, BetterStackService } from '@libs/common/src';

fixDnsForAtlas();

async function bootstrap() {
  validateEnv(PRACTICE_SERVICE_ENV);

  const app = await NestFactory.create(PracticeServiceModule);
  app.use(json({ limit: '50mb' }));
  app.use(urlencoded({ limit: '50mb', extended: true }));
  app.useGlobalPipes(
    new ValidationPipe({
      exceptionFactory: validationException,
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    }),
  );
  const betterStack = app.get(BetterStackService);
  app.useGlobalFilters(new AllExceptionsFilter(betterStack));

  const config = app.get(ConfigService);
  const port = config.getOrThrow<number>('practice.port');
  const host = config.getOrThrow<string>('practice.host');
  await app.listen(port, host);
  const logger = new Logger('Bootstrap');
  logger.log(`practice-service running on http://${host}:${port}`);
}
bootstrap();
