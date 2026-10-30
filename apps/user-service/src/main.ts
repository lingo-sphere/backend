/**
 * @file main.ts
 * @description Điểm khởi động dịch vụ user-service
 */

import { NestFactory } from '@nestjs/core';
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UserServiceModule } from '@apps/user-service/src/user-service.module';
import { USER_SERVICE_ENV, validateEnv } from '@libs/config/src/env.validator';
import { AllExceptionsFilter, fixDnsForAtlas, BetterStackService } from '@libs/common/src';

// Fix DNS for MongoDB Atlas SRV connections
fixDnsForAtlas();

async function bootstrap() {
  validateEnv(USER_SERVICE_ENV);

  const app = await NestFactory.create(UserServiceModule);
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    }),
  );
  const betterStack = app.get(BetterStackService);
  app.useGlobalFilters(new AllExceptionsFilter(betterStack));

  const config = app.get(ConfigService);
  const port = config.getOrThrow<number>('user.port');
  const host = config.getOrThrow<string>('user.host');
  await app.listen(port, host);
  const logger = new Logger('Bootstrap');
  logger.log(`user-service running on http://${host}:${port}`);
}
bootstrap();
