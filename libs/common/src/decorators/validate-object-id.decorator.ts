/**
 * @file validate-object-id.decorator.ts
 * @description Decorator tùy biến hỗ trợ trích xuất dữ liệu yêu cầu hoặc metadata
 */

import { BadRequestException } from '@nestjs/common';
import { Types } from 'mongoose';

export function ValidateObjectId(...paramIndices: number[]): MethodDecorator {
  return function <T>(
    _target: object,
    _propertyKey: string | symbol,
    descriptor: TypedPropertyDescriptor<T>,
  ): TypedPropertyDescriptor<T> | void {
    const originalMethod = descriptor.value;

    if (typeof originalMethod !== 'function') return descriptor;

    descriptor.value = function (this: unknown, ...args: unknown[]) {
      const indicesToValidate =
        paramIndices.length > 0
          ? paramIndices
          : args.map((_, index) => index);

      for (const index of indicesToValidate) {
        const paramValue = args[index];
        if (typeof paramValue === 'string' && paramValue.length > 0) {
          const isBusinessUserId = paramValue.startsWith('usr_') && paramValue.length >= 10;
          const isValidObjectId = Types.ObjectId.isValid(paramValue);

          if (!isBusinessUserId && !isValidObjectId) {
            throw new BadRequestException(`ID không hợp lệ: ${paramValue}`);
          }
        }
      }
      return originalMethod.apply(this, args);
    } as unknown as T;

    return descriptor;
  };
}
