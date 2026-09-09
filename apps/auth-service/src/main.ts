/**
 * @file main.ts
 * @description Điểm khởi động dịch vụ auth-service
 */

import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { AuthServiceModule } from '@apps/auth-service/src/auth-service.module';
import { AUTH_SERVICE_ENV, validateEnv } from '@libs/config/src/env.validator';

async function bootstrap() {
  validateEnv(AUTH_SERVICE_ENV);

  const app = await NestFactory.create(AuthServiceModule);
  const config = app.get(ConfigService);
  const port = config.getOrThrow<number>('auth.port');
  const host = config.getOrThrow<string>('auth.host');
  await app.listen(port, host);
  console.log(`auth-service running on http://${host}:${port}`);
}
bootstrap();
