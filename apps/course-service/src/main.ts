/**
 * @file main.ts
 * @description Điểm khởi động dịch vụ course-service
 */

import { NestFactory } from '@nestjs/core';
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { json, urlencoded } from 'express';
import { CourseServiceModule } from '@apps/course-service/src/course-service.module';
import { COURSE_SERVICE_ENV, validateEnv } from '@libs/config/src/env.validator';
import { AllExceptionsFilter, fixDnsForAtlas, BetterStackService } from '@libs/common/src';

// Fix DNS for MongoDB Atlas SRV connections
fixDnsForAtlas();

async function bootstrap() {
  validateEnv(COURSE_SERVICE_ENV);

  const app = await NestFactory.create(CourseServiceModule);
  app.use(json({ limit: '50mb' }));
  app.use(urlencoded({ limit: '50mb', extended: true }));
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
  const port = config.getOrThrow<number>('course.port');
  const host = config.getOrThrow<string>('course.host');
  await app.listen(port, host);
  const logger = new Logger('Bootstrap');
  logger.log(`course-service running on http://${host}:${port}`);
}
bootstrap();
