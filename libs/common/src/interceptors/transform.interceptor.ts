/**
 * @file transform.interceptor.ts
 * @description Interceptor can thiệp và chuẩn hóa dữ liệu phản hồi API
 */

import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { RESPONSE_MESSAGE_KEY } from '@libs/common/src/decorators/customize.decorator';

export interface Response<T> {
  statusCode: number;
  message: string;
  data: T;
}

@Injectable()
export class TransformInterceptor<T> implements NestInterceptor<T, Response<T> | T> {
  constructor(private reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<Response<T> | T> {
    const http = context.switchToHttp();
    const req = http.getRequest();
    const res = http.getResponse();

    if (req?.headers?.accept?.includes('text/event-stream') || req?.url?.includes('session-stream')) {
      return next.handle();
    }

    return next.handle().pipe(
      map((data) => ({
        statusCode: res?.statusCode || 200,
        message:
          this.reflector.get<string>(RESPONSE_MESSAGE_KEY, context.getHandler()) ||
          'Success',
        data: data !== undefined ? data : null,
      })),
    );
  }
}
