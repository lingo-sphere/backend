import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { ApiGatewayModule } from '@apps/api-gateway/src/api-gateway.module';

async function bootstrap() {
  const app = await NestFactory.create(ApiGatewayModule);
  const config = app.get(ConfigService);
  const port = config.get<number>('gateway.port');
  const host = config.get<string>('gateway.host');
  await app.listen(port, host);
  console.log(`api-gateway running on http://${host}:${port}`);
}
bootstrap();
