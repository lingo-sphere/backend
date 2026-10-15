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

    this.logger.log(`[Trace: ${correlationId}] 🔀 Chuyển tiếp [${method}] ${path} ➔ [${serviceName}-service] (${baseUrl})`);

    this.betterStackService.sendLog({
      level: 'info',
      message: `🔀 [Gateway ➔ ${serviceName}] ${method} ${path}`,
      service: 'api-gateway',
      correlationId,
      context: { method, path, targetService: serviceName, targetUrl },
    });

    const config: AxiosRequestConfig = {
      method,
      url: targetUrl,
      data: body,
      timeout: serviceName === 'ai' || serviceName === 'practice' ? 120000 : 30000,
      headers: {
        'content-type': 'application/json',
        'x-correlation-id': correlationId,
        ...(headers?.['x-user-id'] ? { 'x-user-id': String(headers['x-user-id']) } : {}),
        ...(headers?.['x-user-email'] ? { 'x-user-email': String(headers['x-user-email']) } : {}),
        ...(headers?.['x-user-role'] ? { 'x-user-role': String(headers['x-user-role']) } : {}),
        ...(headers?.authorization ? { authorization: String(headers.authorization) } : {}),
        ...(headers?.['user-agent'] ? { 'user-agent': String(headers['user-agent']) } : {}),
      },
    };

    const maxRetries = 3;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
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

        if (isConnectionError && attempt < maxRetries) {
          this.logger.warn(
            `[Trace: ${correlationId}] [${serviceName}-service] chưa sẵn sàng (${axiosError.code || axiosError.message}). Đang thử lại lần ${attempt}/${maxRetries} sau ${attempt * 800}ms...`,
          );
          await new Promise((resolve) => setTimeout(resolve, attempt * 800));
          continue;
        }

        this.logger.error(`Forward failed [${method}] ${targetUrl}: ${axiosError.message}`, axiosError.stack);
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

    try {
      const response = await firstValueFrom(
        this.httpService.post(targetUrl, formData, {
          headers: {
            'x-correlation-id': correlationId,
            ...(headers?.authorization ? { authorization: String(headers.authorization) } : {}),
          },
        }),
      );
      return response.data;
    } catch (error: unknown) {
      const axiosError = error as AxiosError;
      if (axiosError.response) {
        throw new HttpException(axiosError.response.data as Record<string, unknown>, axiosError.response.status);
      }
      throw new HttpException(
        `Service ${serviceName} is unavailable`,
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
  }
}
