import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { PracticeServiceModule } from '@apps/practice-service/src/practice-service.module';

async function bootstrap() {
  const app = await NestFactory.create(PracticeServiceModule);
  const config = app.get(ConfigService);
  const port = config.get<number>('practice.port');
  const host = config.get<string>('practice.host');
  await app.listen(port, host);
  console.log(`practice-service running on http://${host}:${port}`);
}
bootstrap();
