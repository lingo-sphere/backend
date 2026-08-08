import { NestFactory } from '@nestjs/core';
import { DiscoveryServerModule } from './discovery-server.module';

async function bootstrap() {
  const app = await NestFactory.create(DiscoveryServerModule);
  await app.listen(process.env.port ?? 3000);
}
bootstrap();
