/**
 * @file better-stack.service.ts
 * @description Service xử lý các logic nghiệp vụ chính cho dịch vụ better-stack
 */

import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as https from 'https';

export interface LogPayload {
  level: 'info' | 'warn' | 'error' | 'debug';
  message: string;
  service?: string;
  correlationId?: string;
  context?: Record<string, unknown>;
  [key: string]: unknown;
}

@Injectable()
export class BetterStackService {
  private readonly logger = new Logger(BetterStackService.name);
  private readonly token: string | undefined;
  private readonly host: string | undefined;
  private readonly isEnabled: boolean;
  private readonly httpsAgent = new https.Agent({ keepAlive: true });

  constructor(@Optional() private readonly configService?: ConfigService) {
    this.token = this.configService?.get<string>('BETTERSTACK_SOURCE_TOKEN');
    this.host = this.configService?.get<string>('BETTERSTACK_INGEST_HOST');
    this.isEnabled = !!this.token && !!this.host;

    if (this.isEnabled) {
      this.logger.log('☁️ Better Stack Cloud Logging đã được kích hoạt thành công!');
    }
  }

  sendLog(payload: LogPayload) {
    if (!this.isEnabled || !this.host || !this.token) return;

    setImmediate(() => {
      try {
        const body = JSON.stringify({
          dt: new Date().toISOString(),
          level: payload.level || 'info',
          message: payload.message,
          service: payload.service,
          correlation_id: payload.correlationId,
          ...payload.context,
        });

        const req = https.request({
          hostname: this.host,
          port: 443,
          path: '/',
          method: 'POST',
          agent: this.httpsAgent,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.token}`,
            'Content-Length': Buffer.byteLength(body),
          },
        });

        req.on('error', (err: Error) => {
          this.logger.warn(`[BetterStack] Lỗi gửi log: ${err.message}`);
        });

        req.write(body);
        req.end();
      } catch (err: unknown) {
        const msg = (err as Error)?.message || 'Lỗi không xác định';
        this.logger.warn(`[BetterStack] Không thể serialize log: ${msg}`);
      }
    });
  }
}
