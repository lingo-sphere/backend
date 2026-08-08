import { Controller, Get } from '@nestjs/common';
import { DiscoveryServerService } from '@apps/discovery-server/src/discovery-server.service';

@Controller()
export class DiscoveryServerController {
  constructor(private readonly discoveryServerService: DiscoveryServerService) {}

  @Get()
  getHello(): string {
    return this.discoveryServerService.getHello();
  }
}
