/**
 * @file main.ts
 * @description Điểm khởi động dịch vụ user-service
 */

import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { UserServiceModule } from '@apps/user-service/src/user-service.module';
import { USER_SERVICE_ENV, validateEnv } from '@libs/config/src/env.validator';

async function bootstrap() {
  validateEnv(USER_SERVICE_ENV);

  const app = await NestFactory.create(UserServiceModule);
  const config = app.get(ConfigService);
  const port = config.getOrThrow<number>('user.port');
  const host = config.getOrThrow<string>('user.host');
  await app.listen(port, host);
  console.log(`user-service running on http://${host}:${port}`);
}
bootstrap();
