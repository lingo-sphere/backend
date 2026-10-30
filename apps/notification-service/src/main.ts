/**
 * @file main.ts
 * @description Điểm khởi động dịch vụ notification-service
 */

import { NestFactory } from '@nestjs/core';
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NotificationServiceModule } from '@apps/notification-service/src/notification-service.module';
import { NOTIFICATION_SERVICE_ENV, validateEnv } from '@libs/config/src/env.validator';
import { AllExceptionsFilter, fixDnsForAtlas, BetterStackService } from '@libs/common/src';

// Fix DNS for MongoDB Atlas SRV connections
fixDnsForAtlas();

async function bootstrap() {
  validateEnv(NOTIFICATION_SERVICE_ENV);

  const app = await NestFactory.create(NotificationServiceModule);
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
  const port = config.getOrThrow<number>('notification.port');
  const host = config.getOrThrow<string>('notification.host');
  await app.listen(port, host);
  const logger = new Logger('Bootstrap');
  logger.log(`notification-service running on http://${host}:${port}`);
}
bootstrap();
