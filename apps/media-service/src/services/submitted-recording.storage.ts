import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { createHash } from 'crypto';
import { ObjectId } from 'mongodb';
import { PutObjectCommand, GetObjectCommand, DeleteObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';
import { speakingAudio } from '@libs/common/src/utils/speaking-audio.util';
import { RECORDING_RETENTION_MS } from '@libs/common/src/utils/submitted-recording.util';

export interface RecordingStorage { files: any; s3: any; bucket: string; quota: any }
function scope(input: any) {
  if (!input || !/^[\w-]{1,160}$/.test(input.user_id || '') || !/^[\w-]{1,160}$/.test(input.exercise_id || '') ||
    !/^[\w-]{8,100}$/.test(input.source_id || '') || !['PRACTICE', 'COURSE', 'EXAM'].includes(input.source_service) ||
    !Number.isInteger(input.turn_number) || input.turn_number < 0 || input.turn_number > 100)
    throw new BadRequestException('Thông tin bản ghi đã nộp không hợp lệ');
}
const reference = (row: any) => ({ media_id: String(row._id), storage_key: row.storage_key, mime_type: row.mime_type,
  turn_number: row.recording_turn || 0, sha256: row.content_sha256 });

export async function resolveRecording(store: RecordingStorage, input: { user_id: string; storage_key: string; source_service?: string }) {
  if (!input?.user_id || typeof input.storage_key !== 'string' || input.storage_key.length > 2048) throw new BadRequestException('Tham chiếu bản thu không hợp lệ');
  const row = await store.files.findOne({ user_id: input.user_id, storage_key: input.storage_key,
    user_content_type: 'SPEAKING_RECORDING', is_active: true, isDeleted: { $ne: true },
    recording_deleted_at: { $exists: false }, recording_delete_token: { $exists: false },
    ...(input.source_service ? { recording_source: input.source_service } : {}) });
  if (!row) throw new NotFoundException('Không tìm thấy bản thu thuộc tài khoản này');
  await store.s3.send(new HeadObjectCommand({ Bucket: store.bucket, Key: row.storage_key }), { abortSignal: AbortSignal.timeout(20000) });
  return reference(row);
}

export async function storeRecording(store: RecordingStorage, input: any) {
  scope(input);
  const identity = { recording_source: input.source_service, recording_request: input.source_id,
    recording_exercise: input.exercise_id, recording_turn: input.turn_number, user_id: input.user_id };
  const saved = await store.files.findOne(identity);
  if (saved?.recording_deleted_at || saved?.recording_delete_token) throw new ConflictException('Bản thu đã hết thời hạn lưu hoặc đang được dọn dẹp.');
  // Retry after a response/connection failure returns the existing object, not a new upload.
  const raw = input.audio_data ? speakingAudio(input) : null;
  const hash = raw ? createHash('sha256').update(raw.buffer).digest('hex') : undefined;
  if (saved?.is_active) {
    if (hash && saved.content_sha256 && hash !== saved.content_sha256) throw new ConflictException('Mã bản thu đã được dùng cho nội dung khác');
    await store.quota.settleRecordingQuota(saved._id, input.user_id);
    return reference(saved);
  }
  if (!saved && input.existing_storage_key) {
    const existing = await store.files.findOne({ storage_key: input.existing_storage_key, user_id: input.user_id,
      user_content_type: 'SPEAKING_RECORDING', isDeleted: { $ne: true }, is_active: true });
    if (existing && !existing.recording_source) {
      await store.s3.send(new HeadObjectCommand({ Bucket: store.bucket, Key: existing.storage_key }), { abortSignal: AbortSignal.timeout(20000) });
      await store.files.updateOne({ _id: existing._id, recording_source: { $exists: false } }, { $set: { ...identity,
        recording_expires_at: new Date(Date.now() + RECORDING_RETENTION_MS), recording_registered_at: new Date(),
        recording_quota_counted: true,
        ...(hash ? { content_sha256: hash } : {}) } });
      const adopted = await store.files.findOne(identity);
      if (adopted) return reference(adopted);
    }
    if (!raw) throw new NotFoundException('Không tìm thấy bản ghi gốc thuộc tài khoản này');
  }
  if (!raw) throw new BadRequestException('Thiếu audio gốc để lưu bản nộp');
  if (raw.buffer.length > 8 * 1024 * 1024) throw new BadRequestException('Bản thu vượt quá 8MB');
  const ext = raw.mime.includes('wav') ? 'wav' : raw.mime.includes('mpeg') ? 'mp3' : raw.mime.includes('mp4') || raw.mime.includes('m4a') ? 'm4a' : raw.mime.includes('ogg') || raw.mime.includes('opus') ? 'ogg' : raw.mime.includes('aac') ? 'aac' : 'webm';
  const key = `users/${input.user_id}/speaking/recordings/${input.exercise_id}/${input.source_service.toLowerCase()}/${input.source_id}/turn_${input.turn_number}.${ext}`;
  await store.quota.checkStorageQuota(raw.buffer.length, input.user_id, 'STUDENT', 'USER', saved?.file_size_bytes || 0);
  await store.files.updateOne({ storage_key: key }, { $setOnInsert: { ...identity, storage_key: key, filename: `turn_${input.turn_number}.${ext}`,
    file_path: key, mime_type: raw.mime, file_size_bytes: raw.buffer.length, media_owner_type: 'USER', content_type: 'AUDIO',
    user_content_type: 'SPEAKING_RECORDING', content_id: input.exercise_id, content_sha256: hash, is_active: false,
    isDeleted: false, status: 'TEMP', is_verified: false, upload_state: 'PENDING', recording_upload_verified: false,
    recording_quota_counted: false, recording_quota_released: false, created_at: new Date(),
    recording_registered_at: new Date(),
    // Exam evidence follows the attempt lifetime; practice/course use their existing 60-day policy.
    ...(input.source_service !== 'EXAM' ? { recording_expires_at: new Date(Date.now() + RECORDING_RETENTION_MS) } : {}) } }, { upsert: true });
  const row = await store.files.findOne({ storage_key: key });
  if (!row || row.content_sha256 !== hash || row.user_id !== input.user_id || row.recording_deleted_at || row.recording_delete_token)
    throw new ConflictException('Mã bản thu không khớp nội dung hoặc đã hết hạn');
  if (!row.is_active) {
    await store.files.updateOne({ _id: row._id, is_active: false }, { $set: { upload_state: 'PENDING', is_verified: false } });
    try {
      await store.s3.send(new PutObjectCommand({ Bucket: store.bucket, Key: key, Body: raw.buffer, ContentType: raw.mime }), { abortSignal: AbortSignal.timeout(20000) });
      const uploaded = await store.s3.send(new HeadObjectCommand({ Bucket: store.bucket, Key: key }), { abortSignal: AbortSignal.timeout(20000) });
      if (uploaded.ContentLength !== raw.buffer.length) throw new BadRequestException('Dung lượng bản thu trên R2 không khớp');
    } catch (error: unknown) {
      await store.files.updateOne({ _id: row._id, is_active: false }, { $set: { upload_state: 'FAILED', updated_at: new Date() } });
      throw error;
    }
    await store.files.updateOne({ _id: row._id, is_active: false, recording_deleted_at: { $exists: false } }, {
      $set: { recording_upload_verified: true, is_verified: true, upload_state: 'UPLOADED', updated_at: new Date() },
    });
    await store.quota.settleRecordingQuota(row._id, input.user_id);
  }
  return reference(row);
}

export async function holdRecording(store: RecordingStorage, input: any) {
  if (!ObjectId.isValid(input?.media_id || '') || typeof input.user_id !== 'string') throw new BadRequestException('Mã bản thu không hợp lệ');
  const filter = { _id: new ObjectId(input.media_id), user_id: input.user_id, user_content_type: 'SPEAKING_RECORDING',
    is_active: true, isDeleted: { $ne: true }, recording_deleted_at: { $exists: false }, recording_delete_token: { $exists: false } };
  const held = await store.files.updateOne(filter, { $set: { recording_hold_until: new Date(Date.now() + 10 * 60000) } });
  if (!held.matchedCount) throw new ConflictException('Bản thu không còn khả dụng để chấm hoặc phúc khảo.');
  return store.files.findOne(filter);
}

export async function readRecording(store: RecordingStorage, input: any) {
  const row = await holdRecording(store, input);
  const response = await store.s3.send(new GetObjectCommand({ Bucket: store.bucket, Key: row.storage_key }), { abortSignal: AbortSignal.timeout(20000) });
  if (!response.Body || response.ContentLength > 8 * 1024 * 1024) throw new BadRequestException('Bản thu không khả dụng hoặc quá lớn');
  const chunks: Buffer[] = []; let length = 0;
  for await (const chunk of response.Body) { length += chunk.length; if (length > 8 * 1024 * 1024) throw new BadRequestException('Bản thu quá lớn'); chunks.push(Buffer.from(chunk)); }
  if (!length) throw new BadRequestException('Bản thu trống');
  return { data: Buffer.concat(chunks).toString('base64'), mime_type: row.mime_type };
}

/** Caller must own the database deletion lease. Keep a tiny tombstone for retry safety. */
export async function deleteRecording(store: RecordingStorage, row: any, token: string) {
  const current = await store.files.findOne({ _id: row._id, recording_delete_token: token, recording_deleted_at: { $exists: false } });
  if (!current || !current.recording_source || current.user_content_type !== 'SPEAKING_RECORDING' ||
    !current.storage_key.startsWith(`users/${current.user_id}/speaking/recordings/`)) throw new ConflictException('Không có quyền dọn bản thu này');
  // Never swallow R2 errors: metadata is only expired after successful deletion.
  await store.s3.send(new DeleteObjectCommand({ Bucket: store.bucket, Key: current.storage_key }), { abortSignal: AbortSignal.timeout(20000) });
  const deleted = await store.files.updateOne({ _id: row._id, recording_delete_token: token, recording_deleted_at: { $exists: false } },
    { $set: { is_active: false, isDeleted: true, recording_deleted_at: new Date(), recording_refs_cleaned: false }, $unset: { recording_delete_token: '', recording_delete_started_at: '' } });
  if (deleted.modifiedCount) await store.quota.settleRecordingQuota(row._id, current.user_id, true);
}
