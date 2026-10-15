// Điểm khởi động dịch vụ API Gateway.

import { NestFactory, Reflector } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';
import { Logger, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { join } from 'path';
import { json, urlencoded, Request, Response, NextFunction } from 'express';
import { JwtService } from '@nestjs/jwt';
import { ApiGatewayModule } from '@apps/api-gateway/src/api-gateway.module';
import { API_GATEWAY_ENV, validateEnv } from '@libs/config/src/env.validator';
import { AllExceptionsFilter, BetterStackService, TransformInterceptor, fixDnsForAtlas } from '@libs/common/src';
import { createProxyMiddleware } from 'http-proxy-middleware';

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

  const jwtService = app.get(JwtService);
  const jwtSecret = config.getOrThrow<string>('jwt.accessSecret');

  app.use((req: Request, res: Response, next: NextFunction) => {
    const path = req.path;
    const isDocs =
      path === '/api/docs' ||
      path === '/api/docs/' ||
      path.startsWith('/api/docs/') ||
      path === '/api/docs-json' ||
      path === '/api/docs-yaml';

    if (!isDocs || path === '/api/docs/login' || path === '/api/docs/logout') {
      return next();
    }

    const token =
      req.cookies?.admin_docs_token ||
      req.cookies?.access_token ||
      req.cookies?.lingosphere_access_token ||
      (req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7).trim() : null) ||
      (typeof req.query?.token === 'string' ? req.query.token : null);

    if (token) {
      try {
        const payload = jwtService.verify(token, { secret: jwtSecret }) as { role?: string };
        if (payload && payload.role === 'ADMIN') {
          if (typeof req.query?.token === 'string') {
            const isProduction = config.get<string>('gateway.nodeEnv') === 'production';
            res.cookie('admin_docs_token', token, {
              httpOnly: true,
              secure: isProduction,
              sameSite: 'lax',
              path: '/',
              maxAge: 86400000,
            });
          }
          return next();
        }
      } catch {
        res.clearCookie('admin_docs_token', { path: '/' });
      }
    }

    if (path.endsWith('-json') || path.endsWith('-yaml') || req.headers.accept?.includes('application/json')) {
      return res.status(401).json({
        statusCode: 401,
        message: 'Tài liệu API yêu cầu quyền Quản trị viên (ADMIN)',
      });
    }

    return res.redirect('/api/docs/login');
  });

  const swaggerConfig = new DocumentBuilder()
    .setTitle('LingoSphere Microservices API Gateway')
    .setDescription('Tài liệu API hệ thống LingoSphere Backend Microservices')
    .setVersion('1.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document, {
    customSiteTitle: 'LingoSphere API Documentation (Admin)',
    customfavIcon: '/assets/lingosphere-logo.png',
  });

  const port = config.getOrThrow<number>('gateway.port');
  const host = config.getOrThrow<string>('gateway.host');
  await app.listen(port, host);
  const logger = new Logger('Bootstrap');
  logger.log(`🚀 API Gateway running on http://${host}:${port}`);
  logger.log(`📖 Swagger API Docs protected at http://${host}:${port}/api/docs (Requires ADMIN)`);
}
bootstrap();
