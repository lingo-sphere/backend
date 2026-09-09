/**
 * @file main.ts
 * @description Điểm khởi động dịch vụ discovery-server
 */

import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { DiscoveryServerModule } from '@apps/discovery-server/src/discovery-server.module';
import { DISCOVERY_SERVER_ENV, validateEnv } from '@libs/config/src/env.validator';

async function bootstrap() {
  validateEnv(DISCOVERY_SERVER_ENV);

  const app = await NestFactory.create(DiscoveryServerModule);
  const config = app.get(ConfigService);
  const port = config.getOrThrow<number>('discovery.port');
  const host = config.getOrThrow<string>('discovery.host');
  await app.listen(port, host);
  console.log(`discovery-server running on http://${host}:${port}`);
}
bootstrap();
