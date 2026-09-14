/**
 * @file main.ts
 * @description Điểm khởi động dịch vụ auth-service
 */

import { NestFactory } from '@nestjs/core';
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthServiceModule } from '@apps/auth-service/src/auth-service.module';
import { AUTH_SERVICE_ENV, validateEnv } from '@libs/config/src/env.validator';
import { AllExceptionsFilter, fixDnsForAtlas } from '@libs/common/src';

// Fix DNS for MongoDB Atlas SRV connections
fixDnsForAtlas();

async function bootstrap() {
  validateEnv(AUTH_SERVICE_ENV);

  const app = await NestFactory.create(AuthServiceModule);
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());

  const config = app.get(ConfigService);
  const port = config.getOrThrow<number>('auth.port');
  const host = config.getOrThrow<string>('auth.host');
  await app.listen(port, host);
  const logger = new Logger('Bootstrap');
  logger.log(`auth-service running on http://${host}:${port}`);
}
bootstrap();
