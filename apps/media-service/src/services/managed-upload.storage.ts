import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { ObjectId } from 'mongodb';
import { createHash } from 'crypto';
import { GetObjectCommand, HeadObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';

export interface ManagedUploadStore { files: any; s3: any; bucket: string; quota: any }
export function managedFolder(value: string) {
  const folder = String(value || '').replace(/^\/+|\/+$/g, '');
  if (!folder || folder.length > 1024 || /[:?#\\\s\u0000-\u001f%]/.test(folder) || folder.split('/').some(p => !p || p === '.' || p === '..'))
    throw new BadRequestException('Thư mục media không hợp lệ');
  return folder;
}
export const fileReference = (row: any) => ({ id: row._id, media_id: String(row._id), filename: row.filename,
  storage_key: row.storage_key, url: row.storage_key, file_url: row.storage_key, public_url: row.storage_key,
  mime_type: row.mime_type, file_size_bytes: row.file_size_bytes });

export async function managedHead(store: ManagedUploadStore, key: string) {
  try { return await store.s3.send(new HeadObjectCommand({ Bucket: store.bucket, Key: key }), { abortSignal: AbortSignal.timeout(20000) }); }
  catch (error: unknown) {
    if ((error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode === 404) return null;
    throw error;
  }
}

/** A pending registry row is durable before any bytes are written to R2. */
export async function writeManagedFile(store: ManagedUploadStore, input: {
  key: string; buffer: Buffer; mime: string; filename: string; owner: string; userId?: string; role?: string;
  confirm: boolean; metadata?: Record<string, unknown>;
  requestedId?: string;
}) {
  if (!input.buffer?.length) throw new BadRequestException('Tệp media trống');
  const hash = createHash('sha256').update(input.buffer).digest('hex');
  const writable = { isDeleted: { $ne: true }, is_marked_for_deletion: { $ne: true }, upload_state: { $nin: ['DELETING', 'DELETED', 'ABANDONED'] } };
  const ensureUpdated = (result: { matchedCount: number }) => {
    if (!result.matchedCount) throw new ConflictException('Media đang thay đổi; hãy thử lại');
  };
  let row = await store.files.findOne({ storage_key: input.key });
  if (input.requestedId && (!ObjectId.isValid(input.requestedId) || row && String(row._id) !== input.requestedId)) throw new ConflictException('Mã media đã thuộc nội dung khác');
  if (row?.isDeleted || row?.is_marked_for_deletion || ['DELETING', 'DELETED', 'ABANDONED'].includes(row?.upload_state)) throw new ConflictException('File đã được đánh dấu xóa');
  if (row && (row.media_owner_type !== input.owner || (row.user_id || '') !== (input.userId || ''))) throw new ConflictException('Chủ sở hữu media không khớp');
  if (row?.is_active && !row.content_sha256 && await managedHead(store, input.key)) {
    const existing = await store.s3.send(new GetObjectCommand({ Bucket: store.bucket, Key: input.key }), { abortSignal: AbortSignal.timeout(20000) });
    const existingHash = createHash('sha256').update(Buffer.from(await existing.Body.transformToByteArray())).digest('hex');
    if (existingHash !== hash) throw new ConflictException('File cũ đã tồn tại; cần storage key mới cho nội dung mới');
    ensureUpdated(await store.files.updateOne({ _id: row._id, ...writable }, { $set: { content_sha256: hash, upload_state: 'READY' } }));
    row = await store.files.findOne({ _id: row._id });
  }
  if (row?.content_sha256 && row.content_sha256 !== hash) {
    const semanticRetry = input.owner === 'SYSTEM' && input.metadata?.tts_text_hash &&
      input.metadata.tts_text_hash === row.tts_text_hash && input.metadata.tts_voice === row.tts_voice;
    if (!semanticRetry) throw new ConflictException('Storage key đã thuộc một nội dung khác');
    const present = await managedHead(store, input.key);
    if (present) {
      const original = await store.s3.send(new GetObjectCommand({ Bucket: store.bucket, Key: input.key }), { abortSignal: AbortSignal.timeout(20000) });
      const originalHash = createHash('sha256').update(Buffer.from(await original.Body.transformToByteArray())).digest('hex');
      if (originalHash !== row.content_sha256) throw new ConflictException('Audio TTS trên R2 không khớp bản đăng ký');
      ensureUpdated(await store.files.updateOne({ _id: row._id, ...writable, content_sha256: originalHash }, {
        $set: { upload_state: 'READY', status: input.confirm ? 'CONFIRMED' : 'TEMP', is_active: true, is_verified: true,
          reference_hold_until: new Date(Date.now() + 10 * 60000), updated_at: new Date() },
        ...(input.metadata?.content_id ? { $addToSet: { content_ids: input.metadata.content_id } } : {}),
      }));
      return await store.files.findOne({ _id: row._id });
    }
    await store.quota.checkStorageQuota(input.buffer.length, input.userId, input.role, input.owner, row.file_size_bytes || 0);
    ensureUpdated(await store.files.updateOne({ _id: row._id, ...writable, content_sha256: row.content_sha256 }, {
      $set: { content_sha256: hash, file_size_bytes: input.buffer.length, is_active: false, upload_state: 'PENDING' },
    }));
    row = await store.files.findOne({ _id: row._id });
    if (row.content_sha256 !== hash || row.is_marked_for_deletion) throw new ConflictException('Audio TTS đang được cập nhật');
  }
  if (row?.upload_state === 'READY' && row.is_active && await managedHead(store, input.key)) {
    ensureUpdated(await store.files.updateOne({ _id: row._id, ...writable, upload_state: 'READY', is_active: true, content_sha256: row.content_sha256 }, {
      $set: { reference_hold_until: new Date(Date.now() + 10 * 60000), updated_at: new Date() },
      ...(input.metadata?.content_id ? { $addToSet: { content_ids: input.metadata.content_id } } : {}),
    }));
    if (row.user_id && row.media_owner_type === 'USER') await store.quota.settleUploadQuota(row._id, row.user_id);
    return row;
  }
  await store.quota.checkStorageQuota(input.buffer.length, input.userId, input.role, input.owner, row?.file_size_bytes || 0);
  const now = new Date();
  try {
    await store.files.updateOne({ storage_key: input.key }, { $setOnInsert: {
      _id: input.requestedId ? new ObjectId(input.requestedId) : new ObjectId(), storage_key: input.key, file_path: input.key, filename: input.filename,
      mime_type: input.mime, file_size_bytes: input.buffer.length, media_owner_type: input.owner,
      ...(input.userId ? { user_id: input.userId } : {}),
      content_type: input.mime.startsWith('audio/') ? 'AUDIO' : input.mime.startsWith('image/') ? 'IMAGE' : input.mime.startsWith('video/') ? 'VIDEO' : 'DOCUMENT',
      ...input.metadata, content_sha256: hash, status: 'TEMP', upload_state: 'PENDING', upload_auto_confirm: input.confirm,
      ...(input.metadata?.content_id ? { content_ids: [input.metadata.content_id] } : {}),
      upload_quota_counted: false, upload_quota_released: false, is_active: false, is_verified: false, isDeleted: false,
      is_marked_for_deletion: false, is_high_quality: false, usage_count: 0, created_at: now, updated_at: now, original_uploaded_at: now,
    } }, { upsert: true });
  } catch (error: unknown) { if ((error as { code?: number }).code !== 11000) throw error; }
  row = await store.files.findOne({ storage_key: input.key });
  if (!row || row.content_sha256 && row.content_sha256 !== hash || row.media_owner_type !== input.owner || (row.user_id || '') !== (input.userId || ''))
    throw new ConflictException('Định danh file media không khớp');
  ensureUpdated(await store.files.updateOne({ _id: row._id, ...writable, content_sha256: hash }, { $set: {
    upload_state: 'PENDING', is_active: false, is_verified: false, updated_at: new Date(), reference_hold_until: new Date(Date.now() + 10 * 60000),
  } }));
  try {
    await store.s3.send(new PutObjectCommand({ Bucket: store.bucket, Key: input.key, Body: input.buffer,
      ContentType: input.mime, CacheControl: 'public, max-age=31536000, immutable' }), { abortSignal: AbortSignal.timeout(60000) });
    const actual = await managedHead(store, input.key);
    if (!actual || actual.ContentLength !== input.buffer.length) throw new BadRequestException('Chưa xác minh được dung lượng file trên R2');
    ensureUpdated(await store.files.updateOne({ _id: row._id, ...writable, content_sha256: hash }, { $set: { ...input.metadata, content_sha256: hash,
      file_size_bytes: actual.ContentLength, mime_type: input.mime, upload_state: input.owner === 'USER' ? 'UPLOADED' : 'READY',
      status: input.owner === 'USER' ? 'TEMP' : input.confirm ? 'CONFIRMED' : 'TEMP', is_active: input.owner !== 'USER', is_verified: true, updated_at: new Date(),
      ...(input.confirm ? { reference_hold_until: new Date(Date.now() + 10 * 60000) } : {}) }, $unset: { upload_error: '' } }));
    if (input.userId && input.owner === 'USER') await store.quota.settleUploadQuota(row._id, input.userId);
    return await store.files.findOne({ _id: row._id });
  } catch (error: unknown) {
    // Keep the reservation: a retry or TEMP cleanup can recover an interrupted write.
    await store.files.updateOne({ _id: row._id, ...writable, upload_state: { $in: ['PENDING', 'UPLOADED'] } }, {
      $set: { upload_state: 'FAILED', upload_error: error instanceof Error ? error.message : 'Upload failed', updated_at: new Date() },
    });
    throw error;
  }
}

/** Finalize a presigned PUT; declaring a file size is not evidence of an upload. */
export async function completeManagedUpload(store: ManagedUploadStore, id: string, userId: string, role: string) {
  if (!ObjectId.isValid(id)) throw new BadRequestException('Mã media không hợp lệ');
  let row = await store.files.findOne({ _id: new ObjectId(id), isDeleted: { $ne: true }, is_marked_for_deletion: { $ne: true } });
  if (!row) throw new NotFoundException('Không tìm thấy file media');
  if (row.upload_state === 'ABANDONED') throw new ConflictException('Upload đã được hủy');
  if (row.user_id !== userId && !(row.media_owner_type !== 'USER' && ['ADMIN', 'INSTRUCTOR'].includes(role)))
    throw new BadRequestException('File media không thuộc tài khoản hiện tại');
  const actual = await managedHead(store, row.storage_key);
  if (!actual || !actual.ContentLength) throw new BadRequestException('File chưa được tải đầy đủ lên R2');
  const actualMime = String(actual.ContentType || row.mime_type).split(';')[0].toLowerCase();
  if (actualMime !== String(row.mime_type).split(';')[0].toLowerCase()) throw new BadRequestException('Định dạng file trên R2 không khớp');
  if (row.upload_state !== 'READY') {
    await store.quota.checkStorageQuota(actual.ContentLength, row.user_id, role, row.media_owner_type, row.file_size_bytes || 0);
    const completed = await store.files.updateOne({ _id: row._id, upload_state: row.upload_state,
      is_marked_for_deletion: { $ne: true } }, { $set: { file_size_bytes: actual.ContentLength, mime_type: actualMime,
      upload_state: row.media_owner_type === 'USER' ? 'UPLOADED' : 'READY', status: row.media_owner_type === 'USER' ? 'TEMP' : row.upload_auto_confirm ? 'CONFIRMED' : 'TEMP',
      is_active: row.media_owner_type !== 'USER', is_verified: true, updated_at: new Date(),
      ...(row.upload_auto_confirm ? { reference_hold_until: new Date(Date.now() + 10 * 60000) } : {}) } });
    if (!completed.matchedCount) {
      const current = await store.files.findOne({ _id: row._id });
      if (!['READY', 'UPLOADED'].includes(current?.upload_state) || current.is_marked_for_deletion) throw new ConflictException('Upload đã bị hủy hoặc đang thay đổi');
    }
  }
  if (row.user_id && row.media_owner_type === 'USER' && row.upload_quota_counted === false) await store.quota.settleUploadQuota(row._id, row.user_id);
  row = await store.files.findOne({ _id: row._id });
  return fileReference(row);
}

export async function readManagedFile(store: ManagedUploadStore, key: string) {
  const row = await store.files.findOne({ storage_key: key, is_active: true, isDeleted: { $ne: true }, is_marked_for_deletion: { $ne: true } });
  if (!row) throw new NotFoundException('File media không khả dụng');
  const data = await store.s3.send(new GetObjectCommand({ Bucket: store.bucket, Key: key }), { abortSignal: AbortSignal.timeout(20000) });
  return { row, data };
}
