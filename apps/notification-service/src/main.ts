import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { NotificationServiceModule } from '@apps/notification-service/src/notification-service.module';

async function bootstrap() {
  const app = await NestFactory.create(NotificationServiceModule);
  const config = app.get(ConfigService);
  const port = config.get<number>('notification.port');
  const host = config.get<string>('notification.host');
  await app.listen(port, host);
  console.log(`notification-service running on http://${host}:${port}`);
}
bootstrap();
