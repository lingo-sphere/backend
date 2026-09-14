/**
 * @file main.ts
 * @description Điểm khởi động dịch vụ media-service
 */

import { NestFactory } from '@nestjs/core';
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MediaServiceModule } from '@apps/media-service/src/media-service.module';
import { MEDIA_SERVICE_ENV, validateEnv } from '@libs/config/src/env.validator';
import { AllExceptionsFilter, fixDnsForAtlas } from '@libs/common/src';

// Fix DNS for MongoDB Atlas SRV connections
fixDnsForAtlas();

async function bootstrap() {
  validateEnv(MEDIA_SERVICE_ENV);

  const app = await NestFactory.create(MediaServiceModule);
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());

  const config = app.get(ConfigService);
  const port = config.getOrThrow<number>('media.port');
  const host = config.getOrThrow<string>('media.host');
  await app.listen(port, host);
  const logger = new Logger('Bootstrap');
  logger.log(`media-service running on http://${host}:${port}`);
}
bootstrap();
