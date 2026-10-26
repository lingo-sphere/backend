import { BadRequestException } from '@nestjs/common';
import { ipaMediaKey } from './ipa-admin.util';

/** Persistence boundary for managed practice media. Runtime URLs belong in resolvers. */
export function practiceMediaPayload<T>(input: T): T {
  const fields = new Set(['audio_url', 'image_url', 'video_url', 'audio_segment_url', 'media_url', 'thumbnail_url']);
  const visit = (value: any): any => {
    if (Array.isArray(value)) return value.map(visit);
    if (!value || typeof value !== 'object' || value instanceof Date) return value;
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, fields.has(key) && item != null ? ipaMediaKey(item) : visit(item)]));
  };
  return visit(input);
}
export function generatedPracticeKey(result: { storage_key?: string; url?: string } | null | undefined) {
  const key = ipaMediaKey(result?.storage_key || result?.url || '');
  if (!key) throw new BadRequestException('Dịch vụ media chưa trả storage key hợp lệ');
  return key;
}
