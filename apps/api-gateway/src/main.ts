import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { ApiGatewayModule } from '@apps/api-gateway/src/api-gateway.module';
import { API_GATEWAY_ENV, validateEnv } from '@libs/config/src/env.validator';

async function bootstrap() {
  validateEnv(API_GATEWAY_ENV);

  const app = await NestFactory.create(ApiGatewayModule);
  const config = app.get(ConfigService);
  const port = config.get<number>('gateway.port');
  const host = config.get<string>('gateway.host');
  await app.listen(port, host);
  console.log(`api-gateway running on http://${host}:${port}`);
}
bootstrap();
