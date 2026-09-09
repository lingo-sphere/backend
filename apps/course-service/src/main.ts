/**
 * @file main.ts
 * @description Điểm khởi động dịch vụ course-service
 */

import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { CourseServiceModule } from '@apps/course-service/src/course-service.module';
import { COURSE_SERVICE_ENV, validateEnv } from '@libs/config/src/env.validator';

async function bootstrap() {
  validateEnv(COURSE_SERVICE_ENV);

  const app = await NestFactory.create(CourseServiceModule);
  const config = app.get(ConfigService);
  const port = config.getOrThrow<number>('course.port');
  const host = config.getOrThrow<string>('course.host');
  await app.listen(port, host);
  console.log(`course-service running on http://${host}:${port}`);
}
bootstrap();
