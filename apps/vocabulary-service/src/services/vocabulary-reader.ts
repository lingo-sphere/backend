import { ConflictException } from '@nestjs/common';
import { ClientSession, Connection, Types } from 'mongoose';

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
    result.set(id, { ...row, _id: id });
  }
  return result;
}
