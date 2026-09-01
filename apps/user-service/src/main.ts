/**
 * @file main.ts
 * @description Mã nguồn thành phần main.ts
 */

import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { UserServiceModule } from '@apps/user-service/src/user-service.module';
import { USER_SERVICE_ENV, validateEnv } from '@libs/config/src/env.validator';

async function bootstrap() {
  validateEnv(USER_SERVICE_ENV);

  const app = await NestFactory.create(UserServiceModule);
  const config = app.get(ConfigService);
  const port = config.get<number>('user.port');
  const host = config.get<string>('user.host');
  await app.listen(port, host);
  console.log(`user-service running on http://${host}:${port}`);
}
bootstrap();
