/**
 * @file main.ts
 * @description Mã nguồn thành phần main.ts
 */

import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { CommunityServiceModule } from '@apps/community-service/src/community-service.module';
import { COMMUNITY_SERVICE_ENV, validateEnv } from '@libs/config/src/env.validator';

async function bootstrap() {
  validateEnv(COMMUNITY_SERVICE_ENV);

  const app = await NestFactory.create(CommunityServiceModule);
  const config = app.get(ConfigService);
  const port = config.get<number>('community.port');
  const host = config.get<string>('community.host');
  await app.listen(port, host);
  console.log(`community-service running on http://${host}:${port}`);
}
bootstrap();
