// Điểm khởi động dịch vụ API Gateway.

import { NestFactory, Reflector } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';
import { Logger, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { join } from 'path';
import { json, urlencoded } from 'express';
import { ApiGatewayModule } from '@apps/api-gateway/src/api-gateway.module';
import { API_GATEWAY_ENV, validateEnv } from '@libs/config/src/env.validator';
import { AllExceptionsFilter, BetterStackService, TransformInterceptor, fixDnsForAtlas } from '@libs/common/src';
import { createProxyMiddleware } from 'http-proxy-middleware';

// Fix DNS cho MongoDB Atlas (nếu có)
if (typeof fixDnsForAtlas === 'function') {
  fixDnsForAtlas();
}

async function bootstrap() {
  validateEnv(API_GATEWAY_ENV);

  const app = await NestFactory.create<NestExpressApplication>(ApiGatewayModule);
  const config = app.get(ConfigService);
  const reflector = app.get(Reflector);

  app.use(json({ limit: '50mb' }));
  app.use(urlencoded({ limit: '50mb', extended: true }));
  app.use(cookieParser());
  app.disable('x-powered-by');

  app.use((_req: unknown, res: { removeHeader: (name: string) => void; setHeader: (name: string, value: string) => void }, next: () => void) => {
    res.removeHeader('X-Powered-By');
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  const corsOrigins = config.getOrThrow<string[]>('gateway.corsOrigins');

  app.enableCors({
    origin: corsOrigins,
    credentials: true,
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
  });

  const rawCommunityHost = config.getOrThrow<string>('community.host');
  const communityPort = config.getOrThrow<number>('community.port');
  const communityHost = rawCommunityHost === '0.0.0.0' ? '127.0.0.1' : rawCommunityHost;

  const socketProxy = createProxyMiddleware({
    target: `http://${communityHost}:${communityPort}`,
    pathFilter: '/socket.io',
    ws: true,
    changeOrigin: true,
  });

  app.use(socketProxy);
  const server = app.getHttpServer();
  server.on('upgrade', socketProxy.upgrade);

  app.setBaseViewsDir([
    join(process.cwd(), 'apps', 'api-gateway', 'views'),
    join(__dirname, '..', '..', '..', 'apps', 'api-gateway', 'views'),
  ]);
  app.setViewEngine('ejs');

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  app.useGlobalInterceptors(new TransformInterceptor(reflector));
  const betterStack = app.get(BetterStackService);
  app.useGlobalFilters(new AllExceptionsFilter(betterStack));

  const isProduction = process.env.NODE_ENV === 'production';
  if (!isProduction) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('LingoSphere Microservices API Gateway')
      .setDescription('Tài liệu API hệ thống LingoSphere Backend Microservices')
      .setVersion('1.0')
      .addBearerAuth()
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document);
  }

  const port = config.getOrThrow<number>('gateway.port');
  const host = config.getOrThrow<string>('gateway.host');
  await app.listen(port, host);
  const logger = new Logger('Bootstrap');
  logger.log(`🚀 API Gateway running on http://${host}:${port}`);
  if (!isProduction) {
    logger.log(`📖 Swagger API Docs available at http://${host}:${port}/api/docs`);
  }
}
bootstrap();
