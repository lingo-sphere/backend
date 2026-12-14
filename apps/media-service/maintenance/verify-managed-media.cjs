'use strict';
// node .../verify-managed-media.cjs [--live]
// --live creates only uniquely named verification assets and removes them in finally.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { createHash, randomUUID } = require('node:crypto');
const root = path.resolve(__dirname, '../../..');
require('dotenv').config({ path: path.join(root, '.env'), quiet: true });
require('node:dns').setServers(['1.1.1.1', '8.8.8.8']);
require('ts-node').register({ project: path.join(root, 'tsconfig.json'), transpileOnly: true });
const ts = require('typescript'), options = ts.readConfigFile(path.join(root, 'tsconfig.json'), ts.sys.readFile).config.compilerOptions;
require('tsconfig-paths').register({ baseUrl: root, paths: options.paths });
require('reflect-metadata');
const { archiveExamAnswers, loadExamAudio } = require('../../exam-service/src/utils/exam-recording.util');
const { classifyExamAnswerForAi } = require('../../exam-service/src/utils/exam-sw-grading.util');
const { collectManagedMedia, prepareImportedMedia } = require('../../../libs/common/src/utils/managed-media.util');
const { MediaReferenceModule } = require('../../../libs/common/src/media-reference.module');
const hash = value => createHash('sha256').update(value).digest('hex');
const passed = [];
const pass = text => { passed.push(text); console.log('PASS: ' + text); };
const wav = Buffer.alloc(1644); wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8);
wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(16000, 24);
wav.writeUInt32LE(32000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(wav.length - 44, 40);

async function unit() {
  const key = 'users/verify-user/speaking/recordings/question-1/exam/' + 'a'.repeat(64) + '/turn_0.wav';
  const ref = { media_id: '6b0000000000000000000001', storage_key: key, mime_type: 'audio/wav', turn_number: 0, sha256: hash(wav) };
  const calls = [];
  const discovery = { callService: async (service, route, opts) => {
    calls.push(route); assert.equal(service, 'media'); assert.equal(opts.body.user_id, 'verify-user');
    if (route.endsWith('/store')) { assert.equal(opts.body.source_service, 'EXAM'); assert.ok(opts.body.audio_data.startsWith('data:audio/')); return ref; }
    if (route.endsWith('/resolve')) return ref;
    if (route.endsWith('/read')) return { data: wav.toString('base64'), mime_type: 'audio/wav' };
    throw Error('Unexpected request');
  } };
  const original = [{ question_id: 'question-1', selected_option: 'data:audio/wav;base64,' + wav.toString('base64') }, { question_id: 'question-2', selected_option: 'A' }];
  const archived = await archiveExamAnswers(discovery, 'attempt-1', 'verify-user', original);
  assert.equal(archived[0].selected_option, key); assert.equal(archived[0].recording_media_id, ref.media_id);
  assert.equal(archived[1].selected_option, 'A'); assert.ok(original[0].selected_option.startsWith('data:audio/'));
  assert.equal(classifyExamAnswerForAi({ section: 'SPEAKING', rawSelected: key }), 'SPEAKING_AUDIO');
  assert.equal(classifyExamAnswerForAi({ section: 'SPEAKING', rawSelected: 'users/verify-user/speaking/exam/attempt-1/original.wav' }), 'SPEAKING_AUDIO');
  assert.equal(classifyExamAnswerForAi({ section: 'WRITING', rawSelected: 'Hi.' }), 'WRITING_TEXT');
  const resumed = await archiveExamAnswers(discovery, 'attempt-1', 'verify-user', archived);
  assert.equal(resumed[0].selected_option, key); assert.equal(calls.filter(p => p.endsWith('/store')).length, 1);
  const audio = await loadExamAudio(discovery, 'verify-user', key); assert.equal(hash(Buffer.from(audio.data, 'base64')), ref.sha256);
  pass('Exam draft stores references, resume reuses media, AI receives original bytes, other answers stay intact');
  const refs = collectManagedMedia({ questions: [{ media_url: 'practice/audio/a.mp3' }], prompt_image_id: ref.media_id,
    content_html: '<img src="/media/stream/practice/pictures/a.png"><iframe src="https://www.youtube.com/embed/x"></iframe>' });
  assert.deepEqual(new Set(refs), new Set(['practice/audio/a.mp3', 'practice/pictures/a.png', ref.media_id]));
  pass('Content media collection covers nested questions, media IDs and inline HTML without claiming external embeds');
  const { ExamAttemptService } = require('../../exam-service/src/services/exam-attempt.service');
  const service = Object.create(ExamAttemptService.prototype), writes = [];
  const attempt = { _id: 'attempt-1', user_id: 'verify-user', exam_id: 'missing-exam', interim_answers: [], status: 'IN_PROGRESS' };
  service.discoveryClientService = discovery;
  service.attemptModel = { findOne: async () => ({ ...attempt }), findOneAndUpdate: async (_filter, update) => { writes.push(update); return attempt; },
    updateOne: async (_filter, update) => { writes.push(update); return { matchedCount: 1 }; } };
  service.examModel = { findById: async () => null };
  const synced = await service.syncExamAnswers('attempt-1', 'verify-user', { answers: original }); assert.equal(synced.success, true);
  await assert.rejects(() => service.submitExamAttempt('attempt-1', 'verify-user', { answers: original }));
  for (const write of writes) {
    const stored = write.$set?.interim_answers;
    if (stored) assert.ok(stored.every(a => !String(a.selected_option).startsWith('data:audio')));
  }
  assert.ok(writes.some(w => w.$set?.is_submitting === true && w.$set?.submitted_at instanceof Date));
  pass('Exam sync and submit persist media keys only; submit freezes its clock before archiving');
  const { ServiceUnavailableException } = require('@nestjs/common');
  const background = Object.create(ExamAttemptService.prototype), retries = [];
  background.logger = { warn() {} }; background.attemptModel = { find: () => ({ limit: () => ({ exec: async () => [attempt] }) }),
    updateOne: async (_filter, update) => { retries.push(update); return {}; } };
  background.submitExamAttempt = async () => { throw new ServiceUnavailableException('Media offline'); };
  await background.autoSubmitExpiredAttempts();
  assert.ok(retries.length); assert.ok(retries.every(w => w.$set?.status !== 'EXPIRED' && w.status !== 'EXPIRED'));
  pass('Background exam submission retains saved work for retry while media is unavailable');
  const imported = [{ w: 'word', us: 'audio/vocabulary/us/missing.mp3', uk: 'vocabulary/audio/en-UK/A1/w/word.mp3', m: [{ d: 'definition' }] }];
  const prepared = await prepareImportedMedia(imported, async keys => ({ assets: [{ requested: keys[1], media_id: ref.media_id,
    storage_key: keys[1], file_url: keys[1], mime_type: 'audio/mpeg' }] }));
  assert.equal(prepared[0].us, undefined); assert.equal(prepared[0].uk, imported[0].uk);
  assert.equal(prepared[0].m[0].d, 'definition'); assert.equal(imported[0].us, 'audio/vocabulary/us/missing.mp3');
  pass('Imports/seeds retain vocabulary content and only attach media confirmed by the registry');
  const { SkillSubmissionService } = require('../../progress-service/src/services/skill-submission.service');
  // Both request handlers must persist references, even if the source DB fails
  // after media has accepted the original recording.
  const courseExport = require('../../progress-service/src/services/skill-submission.service');
  const CourseService = SkillSubmissionService || Object.values(courseExport).find(v => typeof v === 'function');
  const course = Object.create(CourseService.prototype); let createdCourse = null, failCreate = true;
  const courseMediaRequests = [];
  course.courseProgressService = { resolveCourseIdForUser: async () => 'course-1' };
  course.assessmentService = { getSession: async () => ({ _id: 'session-1', module_id: 'module-1', test_type: 'CHALLENGE',
    status: 'IN_PROGRESS', expires_at: new Date(Date.now() + 60000), assessment_snapshot: { speaking: { task_prompt: 'Describe your job.' } } }) };
  course.discoveryClientService = { callService: async (_service, route, opts) => {
    assert.ok(route.endsWith('/store')); assert.equal(opts.body.source_service, 'COURSE');
    courseMediaRequests.push(opts.body.source_id); return { ...ref, storage_key: key.replace('/exam/', '/course/') };
  } };
  course.skillSubmissionModel = { findOne: async () => createdCourse, create: async doc => {
    assert.ok(doc.recording_refs?.length); assert.ok(!doc.audio_url.startsWith('data:')); if (failCreate) { failCreate = false; throw new Error('Source DB unavailable'); }
    createdCourse = doc; return doc;
  } };
  course.enqueue = () => {};
  const courseDto = { session_id: 'session-1', audio_url: original[0].selected_option, audio_mime_type: 'audio/wav', async_grading: true };
  await assert.rejects(() => course.submitSkill('verify-user', 'course-1', 'SPEAKING', courseDto));
  await course.submitSkill('verify-user', 'course-1', 'SPEAKING', courseDto);
  assert.equal(courseMediaRequests[0], courseMediaRequests[1]); assert.ok(createdCourse.recording_refs.length);
  pass('Course submission archives first and reuses its media identity after source-DB failure');
  const practiceExport = require('../../practice-service/src/modules/core/services/speaking-practice.service');
  const PracticeService = Object.values(practiceExport).find(v => typeof v === 'function');
  const practice = Object.create(PracticeService.prototype); let practiceRequest;
  practice.speakingModel = { findOne: () => ({ lean: async () => ({ exercise_type: 'ANSWER_QUESTION', prompt_text: 'Describe your work.' }) }) };
  practice.validateRecordingSession = async () => ({ exercise_type: 'ANSWER_QUESTION', prompt_text: 'Describe your work.' });
  practice.discoveryClientService = { callService: async (_service, route, opts) => {
    assert.ok(route.endsWith('/store')); assert.equal(opts.body.source_service, 'PRACTICE');
    return { ...ref, storage_key: key.replace('/exam/', '/practice/') };
  } };
  practice.gradingRequests = { findOne: async () => null, create: async doc => {
    assert.ok(doc.recordings?.length); assert.equal(doc.input.audio_data, undefined); practiceRequest = doc; return doc;
  } };
  practice.speakingAttemptModel = { findOne: async () => null };
  practice.processQueuedSpeaking = async () => {};
  practice.speakingGradingStatus = async () => ({ status: 'PENDING' });
  await practice.submitSpeakingAttempt('verify-user', { exercise_id: 'question-1', recording_session_id: 'session-1', request_id: 'verify-request-1',
    audio_data: original[0].selected_option, mime_type: 'audio/wav', async_grading: true });
  assert.ok(practiceRequest.recordings.length);
  pass('Practice queues only archived references before starting its AI worker');
}

async function live() {
  const mongoose = require('mongoose');
  const { ConfigService } = require('@nestjs/config');
  const { PutObjectCommand, HeadObjectCommand, GetObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
  const { MediaStorageService } = require('../src/services/media-storage.service');
  const { MediaQuotaService } = require('../src/services/media-quota.service');
  const { MediaLifecycleService } = require('../src/services/media-lifecycle.service');
  const token = 'media-flow-verify-' + randomUUID();
  const prefix = 'practice/' + token, userId = 'verify_' + randomUUID().replace(/-/g, '');
  const owned = new Set(), png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6r9sAAAAASUVORK5CYII=', 'base64');
  const connection = await mongoose.createConnection(process.env.MONGODB_URI_MEDIA, { serverSelectionTimeoutMS: 15000 }).asPromise();
  const files = connection.model('MediaFile', require('../src/schemas/media-file.schema').MediaFileSchema);
  const quotas = connection.model('StorageQuota', require('../src/schemas/storage-quota.schema').StorageQuotaSchema);
  const logs = connection.model('MediaUploadLog', require('../src/schemas/media-upload-log.schema').MediaUploadLogSchema);
  const usage = connection.model('MediaUsageLog', require('../src/schemas/media-usage-log.schema').MediaUsageLogSchema);
  const config = new ConfigService({ r2: { accountId: process.env.R2_ACCOUNT_ID, accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY, bucketName: process.env.R2_BUCKET_NAME, publicUrl: process.env.R2_PUBLIC_URL }, gatewayUrl: process.env.API_GATEWAY_URL });
  const quota = new MediaQuotaService(files, quotas, config), storage = new MediaStorageService(files, logs, usage, quota, config);
  const send = storage.s3Client.send.bind(storage.s3Client), bucket = process.env.R2_BUCKET_NAME;
  let failPut = false, failHead = false, failDelete = false, loseDeleteResponse = false, markOnHead, puts = 0, fixture;
  const isOwned = key => key.startsWith(prefix + '/') || key.startsWith('users/' + userId + '/');
  storage.s3Client.send = async (command, ...args) => {
    const key = command.input.Key; if (key) assert.ok(isOwned(key), 'Verification must never write/read another asset');
    if (command instanceof PutObjectCommand) {
      owned.add(key); const row = await files.collection.findOne({ storage_key: key });
      assert.ok(row, 'Registry must exist before R2 PUT'); assert.equal(row.upload_state, 'PENDING'); assert.equal(row.is_verified, false);
      puts++; if (failPut) { failPut = false; throw new Error('Simulated R2 PUT failure'); }
    }
    if (command instanceof HeadObjectCommand && failHead) { failHead = false; throw new Error('Simulated HEAD failure'); }
    if (command instanceof DeleteObjectCommand && failDelete) { failDelete = false; throw new Error('Simulated DELETE failure'); }
    if (command instanceof DeleteObjectCommand && loseDeleteResponse) {
      loseDeleteResponse = false; await send(command, ...args); throw new Error('Simulated lost DELETE response');
    }
    if (command instanceof HeadObjectCommand && markOnHead === key) {
      markOnHead = undefined; const result = await send(command, ...args);
      await files.collection.updateOne({ storage_key: key }, { $set: { is_marked_for_deletion: true } });
      return result;
    }
    return send(command, ...args);
  };
  const request = name => ({ folder: prefix, filename: name + '.png', mime_type: 'image/png', data: png.toString('base64'), source_service: 'MEDIA' });
  const expire = async key => { assert.ok(isOwned(key)); await files.collection.updateOne({ storage_key: key }, {
    $set: { reference_hold_until: new Date(0), upload_url_expires_at: new Date(0) } }); };
  try {
    const asset = await storage.storeSystemAsset(request('image')); const before = puts;
    const retry = await storage.storeSystemAsset(request('image'));
    assert.equal(asset.media_id, retry.media_id); assert.equal(puts, before);
    const object = await send(new GetObjectCommand({ Bucket: bucket, Key: asset.storage_key }));
    assert.equal(hash(Buffer.from(await object.Body.transformToByteArray())), hash(png));
    const confirmed = await storage.confirmMedia([asset.storage_key, asset.media_id], 'verification-content');
    assert.equal(confirmed.verifiedCount, 2);
    const resolved = await storage.resolveSystemAssets([asset.storage_key, prefix + '/missing.png']);
    assert.equal(resolved.assets.length, 1); assert.equal(resolved.assets[0].storage_key, asset.storage_key);
    await assert.rejects(() => storage.confirmMedia([asset.storage_key], undefined, 'other-user', 'STUDENT'));
    pass('Live R2: registry precedes PUT, checksum verified, idempotent retry and key/ID confirmation');
    markOnHead = asset.storage_key;
    await assert.rejects(() => storage.storeSystemAsset(request('image')));
    await files.collection.updateOne({ storage_key: asset.storage_key }, { $set: { is_marked_for_deletion: false } });
    pass('Live MongoDB: cached media cannot be reused when deletion starts during its HEAD check');
    failPut = true; await assert.rejects(() => storage.storeSystemAsset(request('failure')));
    const failed = await files.collection.findOne({ storage_key: { $regex: '^' + prefix + '/failure-' } });
    assert.equal(failed.upload_state, 'FAILED'); assert.equal(failed.is_active, false);
    const recovered = await storage.storeSystemAsset(request('failure')); assert.equal(recovered.media_id, String(failed._id));
    pass('Live R2: failed PUT leaves a recoverable registry reservation; retry reuses its identity');
    const semanticKey = prefix + '/semantic.wav'; failHead = true;
    const semantic = { folder: prefix, filename: 'semantic.wav', mime_type: 'audio/wav', data: wav.toString('base64'), source_service: 'MEDIA' };
    const semanticOptions = { storageKey: semanticKey, metadata: { source: 'SPEAKING_DIALOGUE_TTS', tts_text_hash: 'verification-hash', tts_voice: 'verification-voice' } };
    await assert.rejects(() => storage.storeSystemAsset(semantic, semanticOptions));
    const changed = Buffer.from(wav); changed[changed.length - 1] = 1;
    await storage.storeSystemAsset({ ...semantic, data: changed.toString('base64') }, semanticOptions);
    const kept = await send(new GetObjectCommand({ Bucket: bucket, Key: semanticKey }));
    assert.equal(hash(Buffer.from(await kept.Body.transformToByteArray())), hash(wav));
    pass('Live R2: retry after lost HEAD response adopts verified original TTS bytes');
    const presigned = await storage.getPresignedUploadUrl({ filename: 'private.png', mime_type: 'image/png', file_size_bytes: png.length,
      media_owner_type: 'USER', folder: 'users/' + userId + '/avatars' }, userId, 'STUDENT');
    owned.add(presigned.storage_key);
    const reserved = await files.collection.findOne({ storage_key: presigned.storage_key }); assert.equal(reserved.is_active, false);
    await assert.rejects(() => storage.completeUpload(presigned.media_id, userId, 'STUDENT'));
    const response = await fetch(presigned.upload_url, { method: 'PUT', headers: { 'Content-Type': 'image/png' }, body: png, signal: AbortSignal.timeout(30000) });
    assert.ok(response.ok, 'Presigned PUT failed with HTTP ' + response.status);
    await assert.rejects(() => storage.completeUpload(presigned.media_id, 'other-user', 'STUDENT'));
    await storage.completeUpload(presigned.media_id, userId, 'STUDENT'); await storage.completeUpload(presigned.media_id, userId, 'STUDENT');
    const counted = await quotas.collection.findOne({ owner_id: userId }); assert.equal(counted.current_files, 1); assert.equal(counted.current_storage_bytes, png.length);
    pass('Live R2: presigned upload stays pending until verified; ownership and quota are idempotent');
    const cancel = await storage.getPresignedUploadUrl({ filename: 'cancel.png', mime_type: 'image/png', file_size_bytes: png.length,
      media_owner_type: 'USER', folder: 'users/' + userId + '/avatars' }, userId, 'STUDENT');
    owned.add(cancel.storage_key); await storage.cleanupTempMedia([cancel.storage_key]);
    await assert.rejects(() => storage.completeUpload(cancel.media_id, userId, 'STUDENT'));
    assert.equal((await files.collection.findOne({ storage_key: cancel.storage_key })).upload_state, 'ABANDONED');
    pass('Live R2: canceled presigned upload retains its reservation until URL expiry and cannot be finalized');
    const recordingInput = { user_id: userId, exercise_id: 'verification-exercise', source_service: 'EXAM', source_id: hash(token), turn_number: 0,
      audio_data: 'data:audio/wav;base64,' + wav.toString('base64'), mime_type: 'audio/wav' };
    const recording = await storage.storeSubmittedRecording(recordingInput);
    const again = await storage.storeSubmittedRecording(recordingInput); assert.equal(again.media_id, recording.media_id);
    const played = await storage.readSubmittedRecording({ media_id: recording.media_id, user_id: userId });
    assert.equal(hash(Buffer.from(played.data, 'base64')), hash(wav));
    const recordingQuota = await quotas.collection.findOne({ owner_id: userId });
    assert.equal(recordingQuota.current_files, 2); assert.equal(recordingQuota.current_storage_bytes, png.length + wav.length);
    pass('Live R2: submitted Exam recording is registered before PUT and activates with its quota receipt exactly once');
    const raced = await storage.getPresignedUploadUrl({ filename: 'quota-race.png', mime_type: 'image/png', file_size_bytes: png.length,
      media_owner_type: 'USER', folder: 'users/' + userId + '/avatars' }, userId, 'STUDENT');
    owned.add(raced.storage_key);
    const racePut = await fetch(raced.upload_url, { method: 'PUT', headers: { 'Content-Type': 'image/png' }, body: png, signal: AbortSignal.timeout(30000) });
    assert.ok(racePut.ok);
    const usageBefore = await quotas.collection.findOne({ owner_id: userId });
    await quotas.collection.updateOne({ owner_id: userId }, { $set: { plan_max_storage_bytes: usageBefore.current_storage_bytes } });
    const checkQuota = quota.checkStorageQuota.bind(quota); quota.checkStorageQuota = async () => {};
    try { await assert.rejects(() => storage.completeUpload(raced.media_id, userId, 'STUDENT')); }
    finally { quota.checkStorageQuota = checkQuota; }
    const uncharged = await files.collection.findOne({ storage_key: raced.storage_key });
    assert.equal(uncharged.is_active, false); assert.equal(uncharged.upload_state, 'UPLOADED');
    assert.equal((await quotas.collection.findOne({ owner_id: userId })).current_files, 2);
    await quotas.collection.updateOne({ owner_id: userId }, { $set: { plan_max_storage_bytes: 100 * 1024 * 1024 } });
    await storage.completeUpload(raced.media_id, userId, 'STUDENT');
    assert.equal((await quotas.collection.findOne({ owner_id: userId })).current_files, 3);
    pass('Live MongoDB: quota activation commits atomically; a rejected receipt leaves uploaded bytes unavailable until a valid retry');
    fixture = '_media_flow_verify_' + randomUUID().replace(/-/g, '');
    const fixtureCol = connection.db.collection(fixture); await fixtureCol.insertOne({ media_url: asset.storage_key, isDeleted: false });
    const Controller = MediaReferenceModule.register('COURSE').controllers[0];
    const checker = new Controller({ db: { listCollections: () => ({ toArray: async () => [{ name: fixture }] }), collection: () => fixtureCol } }, 'COURSE');
    assert.deepEqual((await checker.references({ assets: [{ storage_key: asset.storage_key, media_id: asset.media_id }] })).used_keys, [asset.storage_key]);
    await fixtureCol.updateMany({}, { $set: { isDeleted: true } });
    assert.deepEqual((await checker.references({ assets: [{ storage_key: asset.storage_key, media_id: asset.media_id }] })).used_keys, []);
    pass('Live MongoDB: reference endpoint finds actual document references and excludes soft-deleted owners');
    let mode = 'shared';
    const discovery = { callService: async service => mode === 'offline' && service === 'practice' ? null :
      { complete: true, used_keys: mode === 'shared' && service === 'course' ? [asset.storage_key] : [] } };
    const lifecycle = new MediaLifecycleService(files, storage, discovery, {});
    await expire(asset.storage_key);
    await assert.rejects(() => lifecycle.deleteFile(asset.media_id, undefined, 'ADMIN'));
    assert.ok(await send(new HeadObjectCommand({ Bucket: bucket, Key: asset.storage_key })));
    mode = 'offline'; await assert.rejects(() => lifecycle.deleteFile(asset.media_id, undefined, 'ADMIN'));
    mode = 'unused'; failDelete = true; await assert.rejects(() => lifecycle.deleteFile(asset.media_id, undefined, 'ADMIN'));
    assert.ok(await files.collection.findOne({ storage_key: asset.storage_key }));
    await files.collection.updateOne({ storage_key: asset.storage_key }, { $set: {
      is_marked_for_deletion: true, deletion_lease_token: 'interrupted-worker', deletion_lease_until: new Date(0),
    } });
    loseDeleteResponse = true;
    await lifecycle.deleteFile(asset.media_id, undefined, 'ADMIN');
    assert.equal(await files.collection.findOne({ storage_key: asset.storage_key }), null);
    pass('Live R2: shared/offline owners retain files; DELETE failure retains metadata; verified deletion removes both');
    pass('Live R2: expired deletion lease recovers; lost DELETE response confirms absence before removing registry');
    const ambiguous = await storage.storeSystemAsset(request('ambiguous-delete'));
    await expire(ambiguous.storage_key); failDelete = true; failHead = true;
    await assert.rejects(() => lifecycle.deleteFile(ambiguous.media_id, undefined, 'ADMIN'));
    const retainedIntent = await files.collection.findOne({ storage_key: ambiguous.storage_key });
    assert.equal(retainedIntent.upload_state, 'DELETING'); assert.equal(retainedIntent.is_active, false);
    await assert.rejects(() => storage.storeSystemAsset(request('ambiguous-delete')));
    await lifecycle.sweep();
    assert.equal(await files.collection.findOne({ storage_key: ambiguous.storage_key }), null);
    pass('Live R2: uncertain deletion keeps an inactive durable intent and cleanup resumes safely');
    const temp = await storage.storeSystemAsset(request('temp-cleanup'));
    await files.collection.updateOne({ storage_key: temp.storage_key }, { $set: {
      status: 'TEMP', created_at: new Date(Date.now() - 48 * 3600000),
      is_marked_for_deletion: true, deletion_lease_token: 'interrupted-temp-worker', deletion_lease_until: new Date(0),
    } });
    // Limit the real cleanup query to this verification asset; never sweep user files.
    const realModel = storage.mediaFileModel;
    storage.mediaFileModel = { collection: files.collection,
      find: filter => files.find({ ...filter, storage_key: temp.storage_key }),
      findById: id => files.findById(id), deleteOne: filter => files.deleteOne(filter) };
    try {
      await storage.cleanupOrphanedTempMedia();
      assert.ok(await files.collection.findOne({ storage_key: temp.storage_key }), 'Recent attachment hold must protect TEMP media');
      await expire(temp.storage_key);
      await storage.cleanupOrphanedTempMedia();
      assert.equal(await files.collection.findOne({ storage_key: temp.storage_key }), null);
    } finally { storage.mediaFileModel = realModel; }
    pass('Live R2: TEMP cleanup honors recent attachments and resumes an expired worker lease');
  } finally {
    const rows = await files.collection.find({ $or: [{ storage_key: { $regex: '^' + prefix + '/' } }, { user_id: userId }] }).toArray();
    for (const row of rows) {
      assert.ok(isOwned(row.storage_key));
      await send(new DeleteObjectCommand({ Bucket: bucket, Key: row.storage_key }));
      if (row.recording_source && row.recording_quota_counted) {
        await files.collection.updateOne({ _id: row._id }, { $set: { recording_deleted_at: new Date() } });
        await quota.settleRecordingQuota(row._id, userId, true);
      } else if (row.media_owner_type === 'USER' && row.upload_quota_counted === true) await quota.settleUploadQuota(row._id, userId, true);
      await files.collection.deleteOne({ _id: row._id });
    }
    await logs.collection.deleteMany({ storage_key: { $in: [...owned] } });
    await quotas.collection.deleteMany({ owner_id: userId });
    if (fixture) await connection.db.collection(fixture).drop();
    const left = await files.collection.countDocuments({ $or: [{ storage_key: { $regex: '^' + prefix + '/' } }, { user_id: userId }] });
    assert.equal(left, 0);
    storage.s3Client.destroy(); quota.s3Client.destroy(); await connection.close();
    pass('Verification assets, reservations, quota and temporary collection cleaned up');
  }
}
(async () => {
  await unit(); if (process.argv.includes('--live')) await live();
  const dir = path.join(root, '.tmp/media-flow-verification'); fs.mkdirSync(dir, { recursive: true });
  const result = { verified_at: new Date(), live: process.argv.includes('--live'), passed, count: passed.length };
  fs.writeFileSync(path.join(dir, 'result.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify({ passed: passed.length, live: result.live }));
})().catch(error => { console.error(error.stack?.replace(/mongodb(?:\+srv)?:\/\/\S+/g, '[redacted]') || error.name); process.exitCode = 1; });
