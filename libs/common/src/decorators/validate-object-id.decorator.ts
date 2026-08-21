import { BadRequestException } from '@nestjs/common';
import { Types } from 'mongoose';

export function ValidateObjectId(...paramIndices: number[]) {
  return function (target: any, propertyKey: string, descriptor: PropertyDescriptor) {
    const originalMethod = descriptor.value;

    descriptor.value = function (...args: any[]) {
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
    };

    return descriptor;
  };
}
