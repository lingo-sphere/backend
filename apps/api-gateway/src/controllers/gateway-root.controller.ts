// Controller tiếp nhận và xử lý các tuyến API HTTP cho API Gateway.

import { Controller, Get, Res } from '@nestjs/common';
import { Response } from 'express';
import { existsSync } from 'fs';
import { join } from 'path';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import { Public, ResponseMessage } from '@libs/common/src';

@Controller()
export class GatewayRootController {
  constructor(
    private readonly apiGatewayService: ApiGatewayService,
  ) {}

  @Public()
  @Get()
  getLandingPage(@Res() res: Response) {
    return res.render('index', {
      title: 'LingoSphere Platform - Microservices API Gateway',
      totalServices: 13,
      discoveryUrl: '/discovery',
    });
  }

  @Public()
  @Get(['favicon.ico', 'assets/lingosphere-logo.png'])
  getFavicon(@Res() res: Response) {
    const iconPath = join(process.cwd(), 'apps', 'api-gateway', 'views', 'lingosphere-logo.png');
    if (existsSync(iconPath)) {
      return res.sendFile(iconPath);
    }
    return res.redirect('https://www.lingosphere.io.vn/assets/lingosphere-logo.png');
  }

  @Public()
  @ResponseMessage('Kiểm tra trạng thái sức khỏe toàn bộ Microservices thành công')
  @Get(['health', 'system/health'])
  async healthCheck() {
    return this.apiGatewayService.getSystemHealth();
  }

  @Public()
  @ResponseMessage('Lấy danh sách các dịch vụ từ Discovery Server thành công')
  @Get(['discovery', 'system/discovery'])
  async getDiscovery() {
    return this.apiGatewayService.getDiscoveredServices();
  }
}

