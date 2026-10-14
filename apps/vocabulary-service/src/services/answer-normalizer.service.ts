/**
 * @file answer-normalizer.service.ts
 * @description Chuẩn hóa câu trả lời của người dùng trước khi đánh giá (Server-side Answer Normalizer)
 */

import { Injectable } from '@nestjs/common';

@Injectable()
export class AnswerNormalizerService {
  /**
   * Chuẩn hóa text:
   * 1. trim khoảng trắng hai đầu
   * 2. Unicode normalization (NFC)
   * 3. lowercase
   * 4. Chuẩn hóa dấu nháy đơn (’ ‘ ` -> ')
   * 5. Gộp nhiều khoảng trắng liền kề thành 1 space
   * 6. Loại bỏ dấu câu thừa ở cuối chuỗi (. , ! ?)
   */
  normalize(raw: string | undefined | null): string {
    if (!raw) return '';
    return raw
      .trim()
      .normalize('NFC')
      .toLowerCase()
      .replace(/[’‘`]/g, "'")
      .replace(/\s+/g, ' ')
      .replace(/[.,!?]+$/, '');
  }
}
