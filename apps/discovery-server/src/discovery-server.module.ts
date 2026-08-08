import { Module } from '@nestjs/common';
import { DiscoveryServerController } from './discovery-server.controller';
import { DiscoveryServerService } from './discovery-server.service';

@Module({
  imports: [],
  controllers: [DiscoveryServerController],
  providers: [DiscoveryServerService],
})
export class DiscoveryServerModule {}
