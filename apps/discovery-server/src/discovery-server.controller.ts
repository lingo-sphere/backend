/**
 * @file discovery-server.controller.ts
 * @description Controller tiếp nhận và xử lý các tuyến API HTTP cho dịch vụ discovery-server
 */

import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { DiscoveryServerService } from '@apps/discovery-server/src/discovery-server.service';
import { ServiceInstance } from '@apps/discovery-server/src/interfaces/service-instance.interface';
import { RegisterDto } from '@apps/discovery-server/src/dto/register.dto';
import { HeartbeatDto } from '@apps/discovery-server/src/dto/heartbeat.dto';
import { DeregisterDto } from '@apps/discovery-server/src/dto/deregister.dto';

@Controller()
export class DiscoveryServerController {
  constructor(private readonly discoveryServerService: DiscoveryServerService) {}

  @Get()
  getHealth(): { status: string; timestamp: string } {
    return {
      status: 'UP',
      timestamp: new Date().toISOString(),
    };
  }

  @Post('register')
  register(@Body() dto: RegisterDto): ServiceInstance {
    return this.discoveryServerService.register(dto.name, dto.host, dto.port);
  }

  @Post('heartbeat')
  heartbeat(@Body() dto: HeartbeatDto): { success: boolean } {
    const success = this.discoveryServerService.heartbeat(dto.name, dto.host, dto.port);
    return { success };
  }

  @Delete('deregister')
  deregister(@Body() dto: DeregisterDto): { success: boolean } {
    const success = this.discoveryServerService.deregister(dto.name, dto.host, dto.port);
    return { success };
  }

  @Get('services')
  getAllServices(): Record<string, ServiceInstance[]> {
    return this.discoveryServerService.getAllServices();
  }

  @Get('services/:name')
  getService(@Param('name') name: string): ServiceInstance[] {
    return this.discoveryServerService.getService(name);
  }
}
