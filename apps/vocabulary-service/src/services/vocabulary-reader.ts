import { ConflictException } from '@nestjs/common';
import { ClientSession, Connection, Types } from 'mongoose';

/** Chuẩn hóa phiên âm bị lặp biến thể kiểu "ipa1/ (variant) /ipa2" thành 1 phiên âm duy nhất. */
export function normalizeIpaPronunciation(raw?: string, word?: string): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim().replace(/^\/+|\/+$/g, '').trim();
  if (!/\/\s*\([^)]+\)\s*\//.test(trimmed)) return trimmed;

  const wl = String(word || '').trim().toLowerCase();
  const variantRegex = /\(([^)]+)\)\s*\/([^/]+?)(?=\/|\s*\(|$)/g;
  let match: RegExpExecArray | null;
  while ((match = variantRegex.exec(trimmed)) !== null) {
    const variants = match[1]
      .split(/[,;]/)
      .map((v) => v.trim().toLowerCase())
      .filter(Boolean);
    const variantIpa = match[2].trim().replace(/^\/+|\/+$/g, '').trim();
    if (variantIpa && variants.includes(wl)) return variantIpa;
  }

  return trimmed.split(/\s*\/\s*\(/)[0].trim().replace(/^\/+|\/+$/g, '').trim() || trimmed;
}

/** Older imports used ObjectId; current dictionary IDs are strings. */
export async function readVocabularyMap(
  db: Connection,
  ids: string[],
  session?: ClientSession,
) {
  const keys = [...new Set(ids)].flatMap((id) =>
    /^[a-f\d]{24}$/i.test(id) ? [id, new Types.ObjectId(id)] : [id],
  );
  const result = new Map<string, any>();
  if (!keys.length) return result;
  const rows = await db
    .collection<any>('vocabularies')
    .find({ _id: { $in: keys }, isDeleted: { $ne: true } }, { session })
    .toArray();
  for (const row of rows) {
    const id = String(row._id);
    if (result.has(id))
      throw new ConflictException(
        'Mã từ vựng trùng giữa dữ liệu cũ và mới; cần kiểm tra dữ liệu trước khi học.',
      );
    result.set(id, {
      ...row,
      _id: id,
      p: normalizeIpaPronunciation(row.p, row.w),
    });
  }
  return result;
}
