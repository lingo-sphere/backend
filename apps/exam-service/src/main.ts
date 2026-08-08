import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { ExamServiceModule } from '@apps/exam-service/src/exam-service.module';

async function bootstrap() {
  const app = await NestFactory.create(ExamServiceModule);
  const config = app.get(ConfigService);
  const port = config.get<number>('exam.port');
  const host = config.get<string>('exam.host');
  await app.listen(port, host);
  console.log(`exam-service running on http://${host}:${port}`);
}
bootstrap();
