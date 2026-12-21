/**
 * @file all-exceptions.filter.ts
 * @description Exception Filter xử lý và định dạng lỗi ngoại lệ toàn hệ thống
 */

import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
  Optional,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { CORRELATION_ID_HEADER } from '@libs/common/src/middlewares/correlation-id.middleware';
import { BetterStackService } from '@libs/common/src/logger/better-stack.service';

interface ExceptionResponseObject {
  field_errors?: { path: (string | number)[]; messages: string[] }[];
  error_code?: string;
  quota_resets_at?: string;
  retryable?: boolean;
  retry_attempts_remaining?: number;
  speaking_progress?: { completed_turns: number[]; pending_turns: number[] };
  message?: string | string[];
  error?: string;
  statusCode?: number;
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  constructor(@Optional() private readonly betterStack?: BetterStackService) {}

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    const exceptionResponse =
      exception instanceof HttpException
        ? exception.getResponse()
        : null;

    let message: string | string[] = 'Internal Server Error';
    if (typeof exceptionResponse === 'string') {
      message = exceptionResponse;
    } else if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
      const obj = exceptionResponse as ExceptionResponseObject;
      message = obj.message || obj.error || message;
    } else if (exception instanceof Error) {
      message = exception.message;
    }

    const correlationId =
      (request.headers[CORRELATION_ID_HEADER] as string) ||
      (request as Request & { correlationId?: string }).correlationId ||
      'N/A';

    const sanitizedUrl = (request.url || '').replace(
      /([?&](token|code|secret|password|access_token|refresh_token)=)[^&]+/gi,
      '$1***',
    );

    this.logger.error(
      `[Trace: ${correlationId}] [${request.method}] ${sanitizedUrl} - Status: ${status} - Error: ${JSON.stringify(message)}`,
    );

    this.betterStack?.sendLog({
      level: status >= 500 ? 'error' : 'warn',
      message: `[${request.method}] ${sanitizedUrl} ➔ Status ${status}: ${typeof message === 'object' ? JSON.stringify(message) : message}`,
      correlationId: correlationId !== 'N/A' ? correlationId : undefined,
      context: {
        status,
        method: request.method,
        url: sanitizedUrl,
        ip: request.ip,
        userAgent: request.headers['user-agent'],
        errorMessage: message,
      },
    });

    let userMessage = message;
    if (typeof userMessage === 'string') {
      if (
        userMessage === 'Internal Server Error' ||
        userMessage === 'Internal server error' ||
        userMessage.includes('ECONNREFUSED') ||
        userMessage.includes('ENOTFOUND') ||
        userMessage.includes('ETIMEDOUT') ||
        userMessage.includes('is unavailable')
      ) {
        userMessage = 'Dịch vụ tạm thời không thể phản hồi. Vui lòng thử lại sau ít phút.';
      }
    }

    const extraFields: Record<string, unknown> = {};
    if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
      const obj = exceptionResponse as ExceptionResponseObject;
      if (typeof obj.error_code === 'string' && obj.error_code) {
        extraFields.error_code = obj.error_code;
      }
      if (typeof obj.quota_resets_at === 'string' && obj.quota_resets_at) {
        extraFields.quota_resets_at = obj.quota_resets_at;
      }
      if (typeof obj.retryable === 'boolean') {
        extraFields.retryable = obj.retryable;
      }
      if (typeof obj.retry_attempts_remaining === 'number') {
        extraFields.retry_attempts_remaining = obj.retry_attempts_remaining;
      }
      if (obj.speaking_progress && typeof obj.speaking_progress === 'object') {
        extraFields.speaking_progress = obj.speaking_progress;
      }
      if (status === 400 && Array.isArray(obj.field_errors)) {
        extraFields.field_errors = obj.field_errors;
      }
    }

    response.status(status).json({
      statusCode: status,
      message: userMessage,
      ...extraFields,
      correlationId,
      timestamp: new Date().toISOString(),
      path: request.url,
    });
  }
}
