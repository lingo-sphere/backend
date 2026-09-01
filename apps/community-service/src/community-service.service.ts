/**
 * @file community-service.service.ts
 * @description Service xử lý các logic nghiệp vụ chính cho dịch vụ community-service
 */

import { Injectable } from '@nestjs/common';

@Injectable()
export class CommunityServiceService {
  getHello(): string {
    return 'Community Service is running!';
  }
}
