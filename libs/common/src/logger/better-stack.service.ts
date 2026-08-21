import { Injectable, Logger } from '@nestjs/common';
import * as https from 'https';

export interface LogPayload {
  level: 'info' | 'warn' | 'error' | 'debug';
  message: string;
  service?: string;
  correlationId?: string;
  context?: Record<string, any>;
  [key: string]: any;
}

@Injectable()
export class BetterStackService {
  private readonly logger = new Logger(BetterStackService.name);
  private readonly token: string;
  private readonly host: string;
  private readonly isEnabled: boolean;
  private readonly httpsAgent = new https.Agent({ keepAlive: true });

  constructor() {
    this.token = process.env.BETTERSTACK_SOURCE_TOKEN;
    this.host =
      process.env.BETTERSTACK_INGEST_HOST;
    this.isEnabled = !!this.token;

    if (this.isEnabled) {
      this.logger.log('☁️ Better Stack Cloud Logging đã được kích hoạt thành công!');
    }
  }

  /**
   * Bắn log lên Better Stack Cloud (Chạy nền không block bất kỳ request nào)
   */
  sendLog(payload: LogPayload) {
    if (!this.isEnabled) return;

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

        req.on('error', () => {
          // Nuốt lỗi kết nối ngoài lề để không bao giờ ảnh hưởng API chính
        });

        req.write(body);
        req.end();
      } catch {}
    });
  }
}
