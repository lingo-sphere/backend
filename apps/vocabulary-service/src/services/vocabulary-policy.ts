// Tiện ích kiểm tra chính sách quyền và hợp lệ dữ liệu cho dịch vụ từ vựng.

import {
  BadRequestException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';

export const isVocabularyAdmin = (role?: string) => {
  const normalized = String(role || '').toUpperCase();
  return normalized === 'ADMIN' || normalized === 'SUPER_ADMIN' || normalized === 'INSTRUCTOR';
};
export function requireLearner(userId?: string): asserts userId is string {
  if (!userId) throw new UnauthorizedException('Hãy đăng nhập để tiếp tục');
}
export function assertDeckWrite(deck: any, userId?: string, role?: string) {
  requireLearner(userId);
  if (
    !isVocabularyAdmin(role) &&
    (deck.creator_type !== 'USER' || String(deck.creator_id) !== userId)
  )
    throw new ForbiddenException('Bạn không có quyền sửa bộ thẻ này');
}
export const escapeVocabularySearch = (s: string) =>
  s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function validateVocabularySettings(input: any) {
  const result: Record<string, unknown> = {};
  if (input === undefined) return result;
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new BadRequestException('Thiết lập bộ thẻ không hợp lệ');
  if (
    Object.keys(input).some(
      (field) => !['target_band', 'exam_part'].includes(field),
    )
  )
    throw new BadRequestException('Có thiết lập bộ thẻ chưa được hỗ trợ');
  for (const field of ['target_band', 'exam_part'])
    if (input[field] !== undefined) {
      if (typeof input[field] !== 'string' || input[field].length > 40)
        throw new BadRequestException('Thiết lập bộ thẻ không hợp lệ');
      result[field] = input[field];
    }
  return result;
}
