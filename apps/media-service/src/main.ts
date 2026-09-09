/**
 * @file main.ts
 * @description Điểm khởi động dịch vụ media-service
 */

import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { MediaServiceModule } from '@apps/media-service/src/media-service.module';
import { MEDIA_SERVICE_ENV, validateEnv } from '@libs/config/src/env.validator';

async function bootstrap() {
  validateEnv(MEDIA_SERVICE_ENV);

  const app = await NestFactory.create(MediaServiceModule);
  const config = app.get(ConfigService);
  const port = config.getOrThrow<number>('media.port');
  const host = config.getOrThrow<string>('media.host');
  await app.listen(port, host);
  console.log(`media-service running on http://${host}:${port}`);
}
bootstrap();
