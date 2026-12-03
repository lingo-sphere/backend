import { ObjectId } from 'mongodb';
import { MediaQuotaService } from './media-quota.service';
import { storeRecording, readRecording, holdRecording, deleteRecording } from './submitted-recording.storage';
import { SubmittedRecordingRetentionService } from './submitted-recording-retention.service';

function matches(row: any, filter: any): boolean {
  return Object.entries(filter).every(([key, value]: [string, any]) => {
    if (key === '$or') return value.some((item: any) => matches(row, item));
    const actual = row[key];
    if (value && typeof value === 'object' && !(value instanceof Date) && !(value instanceof ObjectId)) {
      return Object.entries(value).every(([op, expected]: [string, any]) => op === '$exists' ? (actual !== undefined) === expected :
        op === '$ne' ? actual !== expected : op === '$in' ? expected.includes(actual) : op === '$lte' ? actual <= expected : op === '$lt' ? actual < expected : false);
    }
    return String(actual) === String(value);
  });
}
function storageFixture() {
  const rows: any[] = [], objects = new Map<string, Buffer>();
  const files = {
    findOne: jest.fn(async (filter: any) => rows.find(row => matches(row, filter))),
    find: jest.fn((filter: any) => ({ sort: () => ({ limit: () => ({ toArray: async () => rows.filter(row => matches(row, filter)) }) }), limit: () => ({ toArray: async () => rows.filter(row => matches(row, filter)) }) })),
    updateOne: jest.fn(async (filter: any, update: any, options?: any) => {
      let row = rows.find(item => matches(item, filter));
      if (!row && options?.upsert) { row = { _id: new ObjectId(), ...update.$setOnInsert }; rows.push(row); }
      if (!row) return { modifiedCount: 0, matchedCount: 0 };
      Object.assign(row, update.$set); for (const key of Object.keys(update.$unset || {})) delete row[key];
      return { modifiedCount: 1, matchedCount: 1 };
    }),
    updateMany: jest.fn(async () => ({})),
  };
  const s3 = { send: jest.fn(async (command: any) => {
    const { Key, Body } = command.input;
    switch (command.constructor.name) {
      case 'PutObjectCommand': objects.set(Key, Buffer.from(Body)); return {};
      case 'DeleteObjectCommand': objects.delete(Key); return {};
      case 'HeadObjectCommand': if (!objects.has(Key)) throw Error('NotFound'); return {};
      default: { const data = objects.get(Key); if (!data) throw Error('NotFound');
        return { ContentLength: data.length, Body: (async function* () { yield data; })() }; }
    }
  }) };
  let bytes = 0;
  const quota = { checkStorageQuota: jest.fn(), settleRecordingQuota: jest.fn(async (id: any, user: string, release = false) => {
    const row = rows.find(item => String(item._id) === String(id)); const key = release ? 'recording_quota_released' : 'recording_quota_counted';
    if (!row[key]) { row[key] = true; bytes += row.file_size_bytes * (release ? -1 : 1); }
  }) };
  const store = { files, s3, quota, bucket: 'test' };
  return { store, rows, objects, files, s3, quota, bytes: () => bytes };
}
const input = { user_id: 'learner', exercise_id: 'exercise', source_id: 'request-0001', source_service: 'PRACTICE',
  turn_number: 0, mime_type: 'audio/webm', audio_data: Buffer.alloc(400, 1).toString('base64') };

describe('Submitted audio storage and expiry', () => {
  it('stores one original object and returns the same reference for a retry', async () => {
    const f = storageFixture(); const first = await storeRecording(f.store, input), again = await storeRecording(f.store, input);
    expect(again).toEqual(first); expect(f.objects.size).toBe(1); expect(f.rows).toHaveLength(1); expect(f.bytes()).toBe(400);
    expect(f.s3.send.mock.calls.filter(call => call[0].constructor.name === 'PutObjectCommand')).toHaveLength(1);
    expect(JSON.stringify(f.rows)).not.toContain(input.audio_data);
  });
  it('rejects replacement bytes for an existing submitted-recording identity', async () => {
    const f = storageFixture(); await storeRecording(f.store, input);
    await expect(storeRecording(f.store, { ...input, audio_data: Buffer.alloc(400, 2).toString('base64') })).rejects.toThrow('nội dung khác');
    expect(f.objects.size).toBe(1); expect(f.bytes()).toBe(400);
  });
  it('does not activate or charge a file when R2 upload fails; retry uses the same key', async () => {
    const f = storageFixture(); f.s3.send.mockRejectedValueOnce(Error('R2 unavailable'));
    await expect(storeRecording(f.store, input)).rejects.toThrow(); expect(f.rows[0].is_active).toBe(false); expect(f.bytes()).toBe(0);
    await storeRecording(f.store, input); expect(f.rows).toHaveLength(1); expect(f.bytes()).toBe(400);
  });
  it('adopts an existing owner recording without another upload or duplicate quota charge', async () => {
    const f = storageFixture(), key = 'users/learner/speaking/recordings/exercise/legacy.webm';
    f.rows.push({ _id: new ObjectId(), user_id: 'learner', storage_key: key, user_content_type: 'SPEAKING_RECORDING', is_active: true, mime_type: 'audio/webm' });
    f.objects.set(key, Buffer.alloc(400, 1));
    const ref = await storeRecording(f.store, { ...input, existing_storage_key: key, audio_data: undefined });
    expect(ref.storage_key).toBe(key); expect(f.objects.size).toBe(1); expect(f.rows).toHaveLength(1);
    expect(f.s3.send.mock.calls[0][0].constructor.name).toBe('HeadObjectCommand'); expect(f.quota.settleRecordingQuota).not.toHaveBeenCalled();
  });
  it('keeps a missing legacy object unadopted instead of trusting stale metadata', async () => {
    const f = storageFixture(), key = 'users/learner/speaking/recordings/exercise/missing.webm';
    f.rows.push({ _id: new ObjectId(), user_id: 'learner', storage_key: key, user_content_type: 'SPEAKING_RECORDING', is_active: true });
    await expect(storeRecording(f.store, { ...input, existing_storage_key: key, audio_data: undefined })).rejects.toThrow('NotFound');
    expect(f.rows[0].recording_source).toBeUndefined();
  });
  it('reads identical audio bytes for regrading and checks ownership', async () => {
    const f = storageFixture(), ref = await storeRecording(f.store, input);
    const audio = await readRecording(f.store, { media_id: ref.media_id, user_id: input.user_id });
    expect(audio.data).toBe(input.audio_data);
    await expect(readRecording(f.store, { media_id: ref.media_id, user_id: 'other-user' })).rejects.toThrow();
  });
  it('cannot acquire a review/read hold after the deletion lease was acquired', async () => {
    const f = storageFixture(), ref = await storeRecording(f.store, input); f.rows[0].recording_delete_token = 'delete-owner';
    await expect(holdRecording(f.store, { media_id: ref.media_id, user_id: input.user_id })).rejects.toThrow();
  });
  it('never marks a file deleted or releases storage quota after an R2 deletion failure', async () => {
    const f = storageFixture(); await storeRecording(f.store, input); const row = f.rows[0]; row.recording_delete_token = 'owner';
    f.s3.send.mockRejectedValueOnce(Error('R2 unavailable'));
    await expect(deleteRecording(f.store, row, 'owner')).rejects.toThrow(); expect(row.recording_deleted_at).toBeUndefined(); expect(f.bytes()).toBe(400);
  });
  it('requires the exact lease before deleting and releases quota once', async () => {
    const f = storageFixture(); await storeRecording(f.store, input); const row = f.rows[0]; row.recording_delete_token = 'owner';
    await expect(deleteRecording(f.store, row, 'wrong-owner')).rejects.toThrow(); expect(f.objects.size).toBe(1);
    await deleteRecording(f.store, row, 'owner'); expect(f.objects.size).toBe(0); expect(f.bytes()).toBe(0); expect(row.recording_deleted_at).toBeInstanceOf(Date);
  });
  it.each(['../other-user', 'user/name'])('rejects unsafe owner/path components: %s', async user_id => {
    const f = storageFixture(); await expect(storeRecording(f.store, { ...input, user_id })).rejects.toThrow(); expect(f.s3.send).not.toHaveBeenCalled();
  });
  it.each([true, false, undefined])('deletes an expired object only on explicit origin approval: %s', async allowed => {
    const f = storageFixture(); await storeRecording(f.store, input); const row = f.rows[0]; row.recording_expires_at = new Date(Date.now() - 86400000);
    const storage = { deleteSubmittedRecording: (value: any, token: string) => deleteRecording(f.store, value, token), settleDeletedRecording: jest.fn() };
    const discovery = { callService: jest.fn(async (_service, path) => path.endsWith('/policy') ? { allow_deletion: allowed } : { cleaned: true }) };
    await new SubmittedRecordingRetentionService({ collection: f.files } as any, storage as any, discovery as any).sweep();
    expect(f.objects.size).toBe(allowed === true ? 0 : 1);
  });
  it('does not select a recording before 60 days or while it is held for review', async () => {
    const f = storageFixture(); await storeRecording(f.store, input); const row = f.rows[0];
    const storage = { deleteSubmittedRecording: jest.fn(), settleDeletedRecording: jest.fn() };
    const discovery = { callService: jest.fn() };
    const service = new SubmittedRecordingRetentionService({ collection: f.files } as any, storage as any, discovery as any);
    await service.sweep(); expect(discovery.callService).not.toHaveBeenCalled();
    row.recording_expires_at = new Date(0); row.recording_hold_until = new Date(Date.now() + 60000);
    await service.sweep(); expect(storage.deleteSubmittedRecording).not.toHaveBeenCalled();
  });
  it('commits per-file quota receipts and counters in the same transaction', async () => {
    const file: any = { _id: new ObjectId(), user_id: 'learner', recording_source: 'PRACTICE', is_active: true, file_size_bytes: 400 };
    const session = { test: true }, updateCounter = jest.fn();
    const quota: any = Object.create(MediaQuotaService.prototype);
    quota.mediaFileModel = { db: { transaction: async (run: any) => run(session) }, collection: {
      findOne: async () => file, updateOne: async (_f, change, options) => { expect(options.session).toBe(session); Object.assign(file, change.$set); },
    } };
    quota.storageQuotaModel = { collection: { updateOne: updateCounter } };
    await quota.settleRecordingQuota(file._id, 'learner'); await quota.settleRecordingQuota(file._id, 'learner');
    expect(updateCounter).toHaveBeenCalledTimes(1);
    file.recording_deleted_at = new Date(); await quota.settleRecordingQuota(file._id, 'learner', true); await quota.settleRecordingQuota(file._id, 'learner', true);
    expect(updateCounter).toHaveBeenCalledTimes(2);
    expect(updateCounter.mock.calls[1][1].$inc.current_storage_bytes).toBe(-400);
  });
});
