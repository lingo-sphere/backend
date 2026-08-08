import { ConfigModuleOptions } from '@nestjs/config';

export const configOptions: ConfigModuleOptions = {
  isGlobal: true,
  envFilePath: ['.env'],
  cache: true,
};
