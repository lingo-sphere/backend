import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { AxiosRequestConfig } from 'axios';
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

  private getServiceUrl(serviceName: MicroserviceName): string {
    const host = this.configService.getOrThrow<string>(`${serviceName}.host`);
    const port = this.configService.getOrThrow<number>(`${serviceName}.port`);
    return `http://${host}:${port}`;
  }

  async getSystemHealth() {
    const isRedisOk = await this.redisService.ping();
    const isRabbitOk = await this.rabbitMQService.checkConnection();
    const registeredServices = await this.discoveryClientService.getAllDiscoveredServices();

    const allExpectedServices = Array.from(new Set([
      ...ALL_MICROSERVICES,
      ...Object.keys(registeredServices),
    ]));

    const microservicesStatus: Record<string, any> = {};
    for (const serviceName of allExpectedServices) {
      const instances = registeredServices[serviceName] || [];
      microservicesStatus[serviceName] = {
        status: instances.length > 0 ? 'UP' : 'OFFLINE',
        instances: instances.length,
        details: instances,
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

  async forwardRequest(
    serviceName: MicroserviceName,
    method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH',
    path: string,
    body?: any,
    headers?: Record<string, any>,
  ) {
    const baseUrl = this.getServiceUrl(serviceName);
    const targetUrl = `${baseUrl}${path}`;

    const correlationId = headers?.['x-correlation-id'] || `trace_${uuidv4()}`;

    this.logger.log(`[Trace: ${correlationId}] 🔀 Chuyển tiếp [${method}] ${path} ➔ [${serviceName}-service]`);

    // ☁️ Bắn log sang Better Stack Cloud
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
      headers: {
        'content-type': 'application/json',
        'x-correlation-id': correlationId,
        ...(headers?.authorization ? { authorization: headers.authorization } : {}),
        ...(headers?.['user-agent'] ? { 'user-agent': headers['user-agent'] } : {}),
      },
    };

    try {
      const response = await firstValueFrom(this.httpService.request(config));
      return response.data;
    } catch (error: any) {
      if (error.response) {
        throw new HttpException(
          error.response.data,
          error.response.status,
        );
      }
      throw new HttpException(
        `Service ${serviceName} is unavailable`,
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
  }

  async forwardUpload(
    serviceName: MicroserviceName,
    path: string,
    file: Express.Multer.File,
    body?: any,
    headers?: Record<string, any>,
  ) {
    const baseUrl = this.getServiceUrl(serviceName);
    const targetUrl = `${baseUrl}${path}`;
    const correlationId = headers?.['x-correlation-id'] || `trace_${uuidv4()}`;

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
            ...(headers?.authorization ? { authorization: headers.authorization } : {}),
          },
        }),
      );
      return response.data;
    } catch (error: any) {
      if (error.response) {
        throw new HttpException(error.response.data, error.response.status);
      }
      throw new HttpException(
        `Service ${serviceName} is unavailable`,
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
  }
}
