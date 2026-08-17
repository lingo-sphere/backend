import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import { Types } from 'mongoose';

/**
 * PipeTransform để kiểm tra và validate Mongo ObjectId ngay tại Controller parameter (@Param('id', ParseObjectIdPipe)).
 */
@Injectable()
export class ParseObjectIdPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (!Types.ObjectId.isValid(value)) {
      throw new BadRequestException('ID không hợp lệ');
    }
    return value;
  }
}
