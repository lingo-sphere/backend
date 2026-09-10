// Pipe xác thực và chuyển đổi định dạng ID (Mongo ObjectId hoặc Business ID) cho toàn bộ hệ thống.

import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import { Types } from 'mongoose';

const KNOWN_BUSINESS_PREFIXES = [
  'usr_',
  'exam_',
  'course_',
  'ch_',
  'ch-',
  'les_',
  'les-',
  'deck_',
  'sub_',
  'pkg_',
  'att_',
  'test_',
];

export function isValidEntityId(value: unknown): boolean {
  if (typeof value !== 'string' || value.trim().length === 0) {
    return false;
  }
  const str = value.trim();
  const isBusinessId =
    KNOWN_BUSINESS_PREFIXES.some((prefix) => str.startsWith(prefix)) ||
    str.includes('-') ||
    str.includes('_');
  const isValidMongoId = Types.ObjectId.isValid(str);
  return isBusinessId || isValidMongoId;
}

@Injectable()
export class ParseObjectIdPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (!isValidEntityId(value)) {
      throw new BadRequestException(`ID không hợp lệ: ${value}`);
    }
    return value;
  }
}
