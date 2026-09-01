/**
 * @file configuration.ts
 * @description Cấu hình cổng dịch vụ và môi trường cho các microservices
 */

import { ConfigModuleOptions } from '@nestjs/config';

export const configOptions: ConfigModuleOptions = {
  isGlobal: true,
  envFilePath: ['.env'],
  cache: true,
};
