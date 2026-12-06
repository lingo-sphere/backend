// Service xử lý các logic nghiệp vụ chính cho api-gateway.

import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { AxiosError, AxiosRequestConfig } from 'axios';
import { IncomingHttpHeaders } from 'http';
import { v4 as uuidv4 } from 'uuid';
import { BetterStackService, RabbitMQService, RedisService } from '@libs/common/src';
import { DiscoveryClientService } from '@libs/config/src';
import { ALL_MICROSERVICES } from '@libs/config/ports.config';

export type MicroserviceName =
  | 'auth'
  | 'user'
  | 'course'
  | 'progress'
  | 'exam'
  | 'media'
  | 'vocabulary'
  | 'community'
  | 'ai'
  | 'practice'
  | 'notification';

export interface MicroserviceStatusItem {
  status: 'UP' | 'OFFLINE';
  instances: number;
  details: unknown[];
}

export interface SystemHealthReport {
  status: 'UP' | 'DEGRADED';
  service: string;
  timestamp: string;
  infrastructure: {
    redis_cache: 'UP' | 'OFFLINE';
    rabbitmq_event_bus: 'UP' | 'OFFLINE';
  };
  microservices: Record<string, MicroserviceStatusItem>;
}

@Injectable()
export class ApiGatewayService {
  private readonly logger = new Logger(ApiGatewayService.name);

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    private readonly redisService: RedisService,
    private readonly rabbitMQService: RabbitMQService,
    private readonly discoveryClientService: DiscoveryClientService,
    private readonly betterStackService: BetterStackService,
  ) {}

  public async getServiceUrl(serviceName: MicroserviceName): Promise<string> {

    try {
      const discovered = await this.discoveryClientService.resolveService(`${serviceName}-service`);
      if (discovered && discovered.host && discovered.port) {
        const host = discovered.host === '0.0.0.0' ? '127.0.0.1' : discovered.host;
        return `http://${host}:${discovered.port}`;
      }
    } catch (error: any) {
      this.logger.warn(`Discovery resolution warning for [${serviceName}-service]: ${error.message}`);
    }

    const rawHost = this.configService.getOrThrow<string>(`${serviceName}.host`);
    const port = this.configService.getOrThrow<number>(`${serviceName}.port`);
    const host = rawHost === '0.0.0.0' ? '127.0.0.1' : rawHost;
    return `http://${host}:${port}`;
  }

  async getSystemHealth(): Promise<SystemHealthReport> {
    const isRedisOk = await this.redisService.ping();
    const isRabbitOk = await this.rabbitMQService.checkConnection();
    const registeredServices = await this.discoveryClientService.getAllDiscoveredServices();

    const allExpectedServices = Array.from(new Set([
      ...ALL_MICROSERVICES,
      ...Object.keys(registeredServices),
    ]));

    const microservicesStatus: Record<string, MicroserviceStatusItem> = {};
    const isProduction = process.env.NODE_ENV === 'production';
    for (const serviceName of allExpectedServices) {
      const instances = (registeredServices[serviceName]) as unknown[];
      microservicesStatus[serviceName] = {
        status: instances && instances.length > 0 ? 'UP' : 'OFFLINE',
        instances: instances ? instances.length : 0,
        details: isProduction ? [] : (instances || []),
      };
    }

    return {
      status: isRedisOk && isRabbitOk ? 'UP' : 'DEGRADED',
      service: 'api-gateway',
      timestamp: new Date().toISOString(),
      infrastructure: {
        redis_cache: isRedisOk ? 'UP' : 'OFFLINE',
        rabbitmq_event_bus: isRabbitOk ? 'UP' : 'OFFLINE',
      },
      microservices: microservicesStatus,
    };
  }

  async getDiscoveredServices() {
    return this.discoveryClientService.getAllDiscoveredServices();
  }

  async forwardRequest(
    serviceName: MicroserviceName,
    method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH',
    path: string,
    body?: unknown,
    headers?: IncomingHttpHeaders | Record<string, string | string[] | undefined>,
  ): Promise<unknown> {
    const baseUrl = await this.getServiceUrl(serviceName);
    const targetUrl = `${baseUrl}${path}`;

    const rawTraceId = headers?.['x-correlation-id'];
    const correlationId = (typeof rawTraceId === 'string' ? rawTraceId : Array.isArray(rawTraceId) ? rawTraceId[0] : undefined) || `trace_${uuidv4()}`;

    const sanitizedPath = path.replace(/([?&](token|code|secret|password|access_token|refresh_token)=)[^&]+/gi, '$1***');
    const sanitizedTargetUrl = targetUrl.replace(/([?&](token|code|secret|password|access_token|refresh_token)=)[^&]+/gi, '$1***');

    this.logger.log(`[Trace: ${correlationId}] 🔀 Chuyển tiếp [${method}] ${sanitizedPath} ➔ [${serviceName}-service] (${baseUrl})`);

    this.betterStackService.sendLog({
      level: 'info',
      message: `🔀 [Gateway ➔ ${serviceName}] ${method} ${sanitizedPath}`,
      service: 'api-gateway',
      correlationId,
      context: { method, path: sanitizedPath, targetService: serviceName, targetUrl: sanitizedTargetUrl },
    });

    const config: AxiosRequestConfig = {
      method,
      url: targetUrl,
      data: body,
      timeout:
        serviceName === 'ai' ||
        serviceName === 'practice' ||
        serviceName === 'progress' ||
        serviceName === 'exam'
          ? 120000
          : 30000,
      headers: {
        'content-type': 'application/json',
        'x-correlation-id': correlationId,
        'x-internal-secret': this.configService.getOrThrow<string>('INTERNAL_GATEWAY_SECRET'),
        ...(headers?.['x-user-id'] ? { 'x-user-id': String(headers['x-user-id']) } : {}),
        ...(headers?.['x-user-email'] ? { 'x-user-email': String(headers['x-user-email']) } : {}),
        ...(headers?.['x-user-role'] ? { 'x-user-role': String(headers['x-user-role']) } : {}),
        ...(headers?.authorization ? { authorization: String(headers.authorization) } : {}),
        ...(headers?.['user-agent'] ? { 'user-agent': String(headers['user-agent']) } : {}),
      },
    };

    const isDev = process.env.NODE_ENV !== 'production';
    const maxRetries = isDev ? 10 : 3;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        const currentBaseUrl = attempt > 1 ? await this.getServiceUrl(serviceName) : baseUrl;
        config.url = `${currentBaseUrl}${path}`;
        const response = await firstValueFrom(this.httpService.request(config));
        return response.data === '' ? null : response.data;
      } catch (error: unknown) {
        const axiosError = error as AxiosError;
        if (axiosError.response) {
          throw new HttpException(
            axiosError.response.data as Record<string, unknown>,
            axiosError.response.status,
          );
        }
        const isConnectionError =
          axiosError.code === 'ECONNREFUSED' ||
          axiosError.code === 'ETIMEDOUT' ||
          axiosError.code === 'ECONNRESET' ||
          (typeof axiosError.message === 'string' && axiosError.message.includes('ECONNREFUSED'));

        // A disconnected write may already have been committed upstream.
        // Only repeat safe reads automatically.
        if (method === 'GET' && isConnectionError && attempt < maxRetries) {
          const delayMs = isDev ? Math.min(1000 + (attempt - 1) * 200, 2000) : attempt * 800;
          this.logger.warn(
            `[Trace: ${correlationId}] [${serviceName}-service] chưa sẵn sàng (${axiosError.code || axiosError.message}). Đang thử lại lần ${attempt}/${maxRetries} sau ${delayMs}ms...`,
          );
          await new Promise((resolve) => setTimeout(resolve, delayMs));
          continue;
        }

        this.logger.error(`Forward failed [${method}] ${config.url}: ${axiosError.message}`, axiosError.stack);
        throw new HttpException(
          `Service ${serviceName} is unavailable: ${axiosError.message}`,
          HttpStatus.SERVICE_UNAVAILABLE,
        );
      }
    }
  }

  async forwardUpload(
    serviceName: MicroserviceName,
    path: string,
    file: any,
    body?: Record<string, unknown>,
    headers?: IncomingHttpHeaders | Record<string, string | string[] | undefined>,
  ): Promise<unknown> {
    const baseUrl = await this.getServiceUrl(serviceName);
    const targetUrl = `${baseUrl}${path}`;
    const rawTraceId = headers?.['x-correlation-id'];
    const correlationId = (typeof rawTraceId === 'string' ? rawTraceId : Array.isArray(rawTraceId) ? rawTraceId[0] : undefined) || `trace_${uuidv4()}`;

    const sanitizedPath = path.replace(/([?&](token|code|secret|password|access_token|refresh_token)=)[^&]+/gi, '$1***');
    const sanitizedTargetUrl = targetUrl.replace(/([?&](token|code|secret|password|access_token|refresh_token)=)[^&]+/gi, '$1***');

    this.logger.log(`[Trace: ${correlationId}] 📤 Chuyển tiếp upload [POST] ${sanitizedPath} ➔ [${serviceName}-service] (${baseUrl})`);

    this.betterStackService.sendLog({
      level: 'info',
      message: `📤 [Gateway ➔ ${serviceName}] Upload ${sanitizedPath}`,
      service: 'api-gateway',
      correlationId,
      context: { method: 'POST', path: sanitizedPath, targetService: serviceName, targetUrl: sanitizedTargetUrl },
    });

    const formData = new FormData();
    const blob = new Blob([new Uint8Array(file.buffer)], { type: file.mimetype });
    formData.append('file', blob, file.originalname);

    if (body) {
      for (const [key, value] of Object.entries(body)) {
        if (value !== undefined && value !== null) {
          formData.append(key, String(value));
        }
      }
    }

    const isDev = process.env.NODE_ENV !== 'production';
    const maxRetries = isDev ? 8 : 2;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        const currentBaseUrl = attempt > 1 ? await this.getServiceUrl(serviceName) : baseUrl;
        const currentTargetUrl = `${currentBaseUrl}${path}`;
        const response = await firstValueFrom(
          this.httpService.post(currentTargetUrl, formData, {
            headers: {
              'x-correlation-id': correlationId,
              'x-internal-secret': this.configService.getOrThrow<string>('INTERNAL_GATEWAY_SECRET'),
              ...(headers?.authorization ? { authorization: String(headers.authorization) } : {}),
              ...(headers?.['x-user-id'] ? { 'x-user-id': String(headers['x-user-id']) } : {}),
              ...(headers?.['x-user-email'] ? { 'x-user-email': String(headers['x-user-email']) } : {}),
              ...(headers?.['x-user-role'] ? { 'x-user-role': String(headers['x-user-role']) } : {}),
            },
          }),
        );
        return response.data;
      } catch (error: unknown) {
        const axiosError = error as AxiosError;
        if (axiosError.response) {
          throw new HttpException(axiosError.response.data as Record<string, unknown>, axiosError.response.status);
        }
        const isConnectionError =
          axiosError.code === 'ECONNREFUSED' ||
          axiosError.code === 'ETIMEDOUT' ||
          axiosError.code === 'ECONNRESET' ||
          (typeof axiosError.message === 'string' && axiosError.message.includes('ECONNREFUSED'));

        if (isConnectionError && attempt < maxRetries) {
          const delayMs = isDev ? 1200 : 800;
          await new Promise((resolve) => setTimeout(resolve, delayMs));
          continue;
        }

        throw new HttpException(
          `Service ${serviceName} is unavailable`,
          HttpStatus.SERVICE_UNAVAILABLE,
        );
      }
    }
  }

  public getMobileAppVersion(platform?: string) {
    const latestVersion = this.configService.get<string>('gateway.mobileLatestVersion') || '1.0.0';
    const minVersion = this.configService.get<string>('gateway.mobileMinVersion') || '1.0.0';
    const forceUpdate = this.configService.get<string>('gateway.mobileForceUpdate') === 'true';
    const androidDownloadUrl = this.configService.get<string>('gateway.mobileAndroidDownloadUrl')
      || this.configService.get<string>('gateway.mobileDownloadUrl')
      || 'https://github.com/lingo-sphere/backend/releases/latest';
    const iosDownloadUrl = this.configService.get<string>('gateway.mobileIosDownloadUrl')
      || 'https://testflight.apple.com';

    const normalizedPlatform = (platform || '').toLowerCase();
    const isIos = normalizedPlatform === 'ios';
    const downloadUrl = isIos ? iosDownloadUrl : androidDownloadUrl;

    return {
      platform: normalizedPlatform || 'all',
      latest_version: latestVersion,
      min_version: minVersion,
      force_update: forceUpdate,
      download_url: downloadUrl,
      store_urls: {
        android: androidDownloadUrl,
        ios: iosDownloadUrl,
      },
      release_date: new Date().toISOString().split('T')[0],
      release_notes: {
        vi: [
          'Hỗ trợ toàn diện 13 Microservices trên nền tảng LingoSphere.',
          'Nâng cấp hệ thống luyện phát âm và nhận diện giọng nói AI Whisper.',
          'Tối ưu hóa hiệu năng, giao diện bài thi TOEIC và kết nối thời gian thực.',
        ],
        en: [
          'Full support for LingoSphere 13 Microservices ecosystem.',
          'Enhanced AI Whisper pronunciation and speech analysis.',
          'Performance optimizations, TOEIC exam UI, and real-time network stability.',
        ],
      },
    };
  }
}
