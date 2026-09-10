// Decorator kiểm tra tính hợp lệ của tham số ID thực thể trong phương thức dịch vụ.

import { BadRequestException } from '@nestjs/common';
import { isValidEntityId } from '@libs/common/src/pipes/parse-object-id.pipe';

export function ValidateObjectId(...paramIndices: number[]): MethodDecorator {
  return function <T>(
    _target: object,
    _propertyKey: string | symbol,
    descriptor: TypedPropertyDescriptor<T>,
  ): TypedPropertyDescriptor<T> | void {
    const originalMethod = descriptor.value;

    if (typeof originalMethod !== 'function') return descriptor;

    const indicesToValidate = paramIndices.length > 0 ? paramIndices : [0];

    const wrapped = function (this: unknown, ...args: unknown[]) {
      for (const index of indicesToValidate) {
        const paramValue = args[index];
        if (typeof paramValue === 'string' && paramValue.length > 0) {
          if (!isValidEntityId(paramValue)) {
            throw new BadRequestException(`ID không hợp lệ: ${paramValue}`);
          }
        }
      }
      return (originalMethod as (...a: unknown[]) => unknown).apply(this, args);
    };

    descriptor.value = wrapped as unknown as T;
    return descriptor;
  };
}
