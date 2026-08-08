import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { ProgressServiceModule } from '@apps/progress-service/src/progress-service.module';

async function bootstrap() {
  const app = await NestFactory.create(ProgressServiceModule);
  const config = app.get(ConfigService);
  const port = config.get<number>('progress.port');
  const host = config.get<string>('progress.host');
  await app.listen(port, host);
  console.log(`progress-service running on http://${host}:${port}`);
}
bootstrap();
