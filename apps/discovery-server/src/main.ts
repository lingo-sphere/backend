/**
 * @file main.ts
 * @description Mã nguồn thành phần main.ts
 */

import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { DiscoveryServerModule } from '@apps/discovery-server/src/discovery-server.module';
import { DISCOVERY_SERVER_ENV, validateEnv } from '@libs/config/src/env.validator';

async function bootstrap() {
  validateEnv(DISCOVERY_SERVER_ENV);

  const app = await NestFactory.create(DiscoveryServerModule);
  const config = app.get(ConfigService);
  const port = config.get<number>('discovery.port');
  const host = config.get<string>('discovery.host');
  await app.listen(port, host);
  console.log(`discovery-server running on http://${host}:${port}`);
}
bootstrap();
