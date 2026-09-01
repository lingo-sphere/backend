/**
 * @file main.ts
 * @description Mã nguồn thành phần main.ts
 */

import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { AuthServiceModule } from '@apps/auth-service/src/auth-service.module';
import { AUTH_SERVICE_ENV, validateEnv } from '@libs/config/src/env.validator';

async function bootstrap() {
  validateEnv(AUTH_SERVICE_ENV);

  const app = await NestFactory.create(AuthServiceModule);
  const config = app.get(ConfigService);
  const port = config.get<number>('auth.port');
  const host = config.get<string>('auth.host');
  await app.listen(port, host);
  console.log(`auth-service running on http://${host}:${port}`);
}
bootstrap();

