// Module cấu hình các thành phần controllers và providers cho discovery-server.

import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DiscoveryServerController } from '@apps/discovery-server/src/discovery-server.controller';
import { DiscoveryServerService } from '@apps/discovery-server/src/discovery-server.service';
import { configOptions } from '@libs/config/configuration';
import { DISCOVERY_SERVER_CONFIG } from '@libs/config/ports.config';

@Module({
  imports: [
    ConfigModule.forRoot({
      ...configOptions,
      load: [DISCOVERY_SERVER_CONFIG],
    }),
  ],
  controllers: [DiscoveryServerController],
  providers: [DiscoveryServerService],
})
export class DiscoveryServerModule {}
