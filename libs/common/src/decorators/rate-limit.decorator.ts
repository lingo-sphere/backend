// Decorator định nghĩa cấu hình giới hạn tần suất gửi yêu cầu cho endpoint.

import { SetMetadata } from '@nestjs/common';

export const RATE_LIMIT_KEY = 'rate_limit_options';

export interface RateLimitOptions {
  points: number;
  duration: number;
  message?: string;
}

export const RateLimit = (options: RateLimitOptions) => SetMetadata(RATE_LIMIT_KEY, options);
