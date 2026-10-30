import { validationException } from '@libs/common/src/utils/validation-error.util';
/**
 * @file main.ts
 * @description Điểm khởi động dịch vụ vocabulary-service
 */

import { NestFactory } from '@nestjs/core';
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { VocabularyServiceModule } from '@apps/vocabulary-service/src/vocabulary-service.module';
import { VOCABULARY_SERVICE_ENV, validateEnv } from '@libs/config/src/env.validator';
import { AllExceptionsFilter, fixDnsForAtlas, BetterStackService } from '@libs/common/src';

// Fix DNS for MongoDB Atlas SRV connections
fixDnsForAtlas();

async function bootstrap() {
  validateEnv(VOCABULARY_SERVICE_ENV);

  const app = await NestFactory.create(VocabularyServiceModule);
  app.useGlobalPipes(
    new ValidationPipe({
      exceptionFactory: validationException,
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    }),
  );
  const betterStack = app.get(BetterStackService);
  app.useGlobalFilters(new AllExceptionsFilter(betterStack));

  const config = app.get(ConfigService);
  const port = config.getOrThrow<number>('vocabulary.port');
  const host = config.getOrThrow<string>('vocabulary.host');
  await app.listen(port, host);
  const logger = new Logger('Bootstrap');
  logger.log(`vocabulary-service running on http://${host}:${port}`);
}
bootstrap();
