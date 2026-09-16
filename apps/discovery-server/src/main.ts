/**
 * @file main.ts
 * @description Điểm khởi động dịch vụ discovery-server
 */

import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DiscoveryServerModule } from '@apps/discovery-server/src/discovery-server.module';
import { DISCOVERY_SERVER_ENV, validateEnv } from '@libs/config/src/env.validator';
import { fixDnsForAtlas } from '@libs/common/src/utils/dns-fix';

// Fix DNS for MongoDB Atlas SRV connections
fixDnsForAtlas();

async function bootstrap() {
  validateEnv(DISCOVERY_SERVER_ENV);

  const app = await NestFactory.create(DiscoveryServerModule);
  const config = app.get(ConfigService);
  const port = config.getOrThrow<number>('discovery.port');
  const host = config.getOrThrow<string>('discovery.host');
  await app.listen(port, host);
  const logger = new Logger('Bootstrap');
  logger.log(`discovery-server running on http://${host}:${port}`);
}
bootstrap();
