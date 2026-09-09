/**
 * @file gateway-root.controller.ts
 * @description Controller tiếp nhận và xử lý các tuyến API HTTP cho dịch vụ gateway-root
 */

import { Controller, Get, Res } from '@nestjs/common';
import { Response } from 'express';
import { ConfigService } from '@nestjs/config';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import { Public, ResponseMessage } from '@libs/common/src';

@Controller()
export class GatewayRootController {
  constructor(
    private readonly apiGatewayService: ApiGatewayService,
    private readonly configService: ConfigService,
  ) {}

  @Public()
  @Get()
  getLandingPage(@Res() res: Response) {
    return res.render('index', {
      title: 'LingoSphere Platform - Microservices API Gateway',
      totalServices: 13,
      discoveryUrl: this.configService.getOrThrow<string>('discovery.url'),
    });
  }

  @Public()
  @ResponseMessage('Kiểm tra trạng thái sức khỏe toàn bộ Microservices thành công')
  @Get('system/health')
  async healthCheck() {
    return this.apiGatewayService.getSystemHealth();
  }
}
