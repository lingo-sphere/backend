import { NestFactory } from '@nestjs/core';
import { PracticeServiceModule } from './practice-service.module';

async function bootstrap() {
  const app = await NestFactory.create(PracticeServiceModule);
  await app.listen(process.env.port ?? 3000);
}
bootstrap();
