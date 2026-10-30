import { validationException } from '@libs/common/src/utils/validation-error.util';
/**
 * @file main.ts
 * @description Điểm khởi động dịch vụ media-service
 */

import { NestFactory } from '@nestjs/core';
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { json, urlencoded } from 'express';
import { MediaServiceModule } from '@apps/media-service/src/media-service.module';
import { MEDIA_SERVICE_ENV, validateEnv } from '@libs/config/src/env.validator';
import { AllExceptionsFilter, fixDnsForAtlas, BetterStackService } from '@libs/common/src';

// Fix DNS for MongoDB Atlas SRV connections
if (typeof fixDnsForAtlas === 'function') {
  fixDnsForAtlas();
}

async function bootstrap() {
  validateEnv(MEDIA_SERVICE_ENV);

  const app = await NestFactory.create(MediaServiceModule);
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
  const port = config.getOrThrow<number>('media.port');
  const host = config.getOrThrow<string>('media.host');
  await app.listen(port, host);
  const logger = new Logger('Bootstrap');
  logger.log(`media-service running on http://${host}:${port}`);
}
bootstrap();
