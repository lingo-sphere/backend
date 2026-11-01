/**
 * @file main.ts
 * @description Điểm khởi động dịch vụ community-service
 */

import { NestFactory } from '@nestjs/core';
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CommunityServiceModule } from '@apps/community-service/src/community-service.module';
import { COMMUNITY_SERVICE_ENV, validateEnv } from '@libs/config/src/env.validator';
import { AllExceptionsFilter, fixDnsForAtlas, BetterStackService } from '@libs/common/src';

// Fix DNS for MongoDB Atlas SRV connections
fixDnsForAtlas();

async function bootstrap() {
  validateEnv(COMMUNITY_SERVICE_ENV);

  const app = await NestFactory.create(CommunityServiceModule);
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
  const port = config.getOrThrow<number>('community.port');
  const host = config.getOrThrow<string>('community.host');
  await app.listen(port, host);
  const logger = new Logger('Bootstrap');
  logger.log(`community-service running on http://${host}:${port}`);
}
bootstrap();
