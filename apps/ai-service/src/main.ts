/**
 * @file main.ts
 * @description Mã nguồn thành phần main.ts
 */

import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { AiServiceModule } from '@apps/ai-service/src/ai-service.module';
import { AI_SERVICE_ENV, validateEnv } from '@libs/config/src/env.validator';

async function bootstrap() {
  validateEnv(AI_SERVICE_ENV);

  const app = await NestFactory.create(AiServiceModule);
  const config = app.get(ConfigService);
  const port = config.get<number>('ai.port');
  const host = config.get<string>('ai.host');
  await app.listen(port, host);
  console.log(`ai-service running on http://${host}:${port}`);
}
bootstrap();
