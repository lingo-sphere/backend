/**
 * @file main.ts
 * @description Điểm khởi động dịch vụ practice-service
 */

import { NestFactory } from '@nestjs/core';
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PracticeServiceModule } from '@apps/practice-service/src/practice-service.module';
import { PRACTICE_SERVICE_ENV, validateEnv } from '@libs/config/src/env.validator';
import { AllExceptionsFilter, fixDnsForAtlas } from '@libs/common/src';

// Fix DNS for MongoDB Atlas SRV connections
fixDnsForAtlas();

async function bootstrap() {
  validateEnv(PRACTICE_SERVICE_ENV);

  const app = await NestFactory.create(PracticeServiceModule);
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());

  const config = app.get(ConfigService);
  const port = config.getOrThrow<number>('practice.port');
  const host = config.getOrThrow<string>('practice.host');
  await app.listen(port, host);
  const logger = new Logger('Bootstrap');
  logger.log(`practice-service running on http://${host}:${port}`);
}
bootstrap();
