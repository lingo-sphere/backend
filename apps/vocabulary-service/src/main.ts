/**
 * @file main.ts
 * @description Điểm khởi động dịch vụ vocabulary-service
 */

import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { VocabularyServiceModule } from '@apps/vocabulary-service/src/vocabulary-service.module';
import { VOCABULARY_SERVICE_ENV, validateEnv } from '@libs/config/src/env.validator';

async function bootstrap() {
  validateEnv(VOCABULARY_SERVICE_ENV);

  const app = await NestFactory.create(VocabularyServiceModule);
  const config = app.get(ConfigService);
  const port = config.getOrThrow<number>('vocabulary.port');
  const host = config.getOrThrow<string>('vocabulary.host');
  await app.listen(port, host);
  console.log(`vocabulary-service running on http://${host}:${port}`);
}
bootstrap();
