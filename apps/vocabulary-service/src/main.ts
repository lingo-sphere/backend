/**
 * @file main.ts
 * @description Mã nguồn thành phần main.ts
 */

import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { VocabularyServiceModule } from '@apps/vocabulary-service/src/vocabulary-service.module';
import { VOCABULARY_SERVICE_ENV, validateEnv } from '@libs/config/src/env.validator';

async function bootstrap() {
  validateEnv(VOCABULARY_SERVICE_ENV);

  const app = await NestFactory.create(VocabularyServiceModule);
  const config = app.get(ConfigService);
  const port = config.get<number>('vocabulary.port');
  const host = config.get<string>('vocabulary.host');
  await app.listen(port, host);
  console.log(`vocabulary-service running on http://${host}:${port}`);
}
bootstrap();
