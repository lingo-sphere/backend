import { ConflictException } from '@nestjs/common';
import { ClientSession, Connection, Types } from 'mongoose';
import type { RedisService } from '@libs/common/src/redis/redis.service';

export const USER_REALTIME_EVENT_CHANNEL = 'lingo_user_realtime_event';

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

/** Đếm chính xác số lượng từ hợp lệ trong Sổ tay đã lưu (khớp với pagination.total của getSavedVocabulary). */
export async function countValidSavedVocabulary(
  db: Connection,
  userId: string,
  session?: ClientSession,
): Promise<number> {
  const rows = await db
    .collection('user_vocabulary_items')
    .aggregate(
      [
        { $match: { user_id: userId } },
        {
          $lookup: {
            from: 'vocabularies',
            let: { id: '$lexical_item_id' },
            pipeline: [
              {
                $match: {
                  $expr: { $eq: [{ $toString: '$_id' }, '$$id'] },
                  isDeleted: { $ne: true },
                },
              },
              { $project: { m: 1 } },
            ],
            as: 'vocab',
          },
        },
        { $unwind: '$vocab' },
        { $set: { meaning: { $arrayElemAt: ['$vocab.m', '$meaning_index'] } } },
        { $match: { meaning: { $ne: null, $exists: true } } },
        { $count: 'total' },
      ],
      session ? { session } : undefined,
    )
    .toArray();
  return Number(rows?.[0]?.total || 0);
}

/** Phát sự kiện realtime cập nhật Sổ tay đã lưu qua Redis Pub/Sub tới API Gateway SSE stream. */
export async function publishSavedVocabularyUpdate(
  redisService: RedisService | undefined,
  payload: {
    user_id: string;
    saved_count: number;
    action: 'SAVED' | 'UNSAVED' | 'PACKAGED_REMOVED';
    saved_id?: string;
    lexical_item_id?: string;
    meaning_index?: number;
    removed_ids?: string[];
  },
): Promise<void> {
  if (!redisService) return;
  try {
    await redisService.getClient().publish(
      USER_REALTIME_EVENT_CHANNEL,
      JSON.stringify({
        type: 'VOCABULARY_SAVED_UPDATED',
        ...payload,
        timestamp: Date.now(),
      }),
    );
  } catch {
  }
}
