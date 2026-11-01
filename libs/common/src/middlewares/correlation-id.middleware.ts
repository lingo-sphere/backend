// Middleware tạo correlation ID cho mỗi yêu cầu và gỡ bỏ secret nội bộ từ client bên ngoài.

import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';

export const CORRELATION_ID_HEADER = 'x-correlation-id';

export interface RequestWithCorrelationId extends Request {
  correlationId?: string;
}

@Injectable()
export class CorrelationIdMiddleware implements NestMiddleware {
  use(req: RequestWithCorrelationId, res: Response, next: NextFunction) {
    delete req.headers['x-internal-secret'];
    const correlationId = (req.headers[CORRELATION_ID_HEADER] as string) || `trace_${uuidv4()}`;
    req.correlationId = correlationId;
    req.headers[CORRELATION_ID_HEADER] = correlationId;
    res.setHeader(CORRELATION_ID_HEADER, correlationId);
    next();
  }
}
