/**
 * @file main.ts
 * @description Mã nguồn thành phần main.ts
 */

import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { PracticeServiceModule } from '@apps/practice-service/src/practice-service.module';
import { PRACTICE_SERVICE_ENV, validateEnv } from '@libs/config/src/env.validator';

async function bootstrap() {
  validateEnv(PRACTICE_SERVICE_ENV);

  const app = await NestFactory.create(PracticeServiceModule);
  const config = app.get(ConfigService);
  const port = config.get<number>('practice.port');
  const host = config.get<string>('practice.host');
  await app.listen(port, host);
  console.log(`practice-service running on http://${host}:${port}`);
}
bootstrap();
