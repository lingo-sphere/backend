/**
 * @file community-service.controller.ts
 * @description Controller tiếp nhận và xử lý các tuyến API HTTP cho dịch vụ community-service
 */

import { Controller, Get } from '@nestjs/common';
import { CommunityServiceService } from '@apps/community-service/src/community-service.service';

@Controller()
export class CommunityServiceController {
  constructor(private readonly communityServiceService: CommunityServiceService) {}

  @Get()
  getHello(): string {
    return this.communityServiceService.getHello();
  }
}
