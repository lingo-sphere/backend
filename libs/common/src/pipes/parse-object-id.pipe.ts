/**
 * @file parse-object-id.pipe.ts
 * @description Mã nguồn thành phần parse-object-id.pipe.ts
 */

import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import { Types } from 'mongoose';

@Injectable()
export class ParseObjectIdPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (!Types.ObjectId.isValid(value)) {
      throw new BadRequestException('ID không hợp lệ');
    }
    return value;
  }
}
