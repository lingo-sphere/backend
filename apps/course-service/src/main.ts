import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { CourseServiceModule } from '@apps/course-service/src/course-service.module';

async function bootstrap() {
  const app = await NestFactory.create(CourseServiceModule);
  const config = app.get(ConfigService);
  const port = config.get<number>('course.port');
  const host = config.get<string>('course.host');
  await app.listen(port, host);
  console.log(`course-service running on http://${host}:${port}`);
}
bootstrap();
