'use strict';
// Adopt already archived exam recordings and replace inline answer copies.
// Read-only by default; --apply backs up every affected document before updating.
const fs = require('node:fs'), path = require('node:path'), { createHash } = require('node:crypto');
const root = path.resolve(__dirname, '../../..');
require('dotenv').config({ path: path.join(root, '.env'), quiet: true });
require('node:dns').setServers(['1.1.1.1', '8.8.8.8']);
const { MongoClient, ObjectId, BSON } = require('mongodb');
const { S3Client, GetObjectCommand } = require('@aws-sdk/client-s3');
const sha = value => createHash('sha256').update(value).digest('hex');
const ejson = value => BSON.EJSON.stringify(value, { relaxed: false });
const serialize = value => BSON.EJSON.stringify(value);
(async () => {
  const exam = new MongoClient(process.env.MONGODB_URI_EXAM), media = new MongoClient(process.env.MONGODB_URI_MEDIA);
  const s3 = new S3Client({ region: 'auto', endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY }, maxAttempts: 2 });
  try {
    await Promise.all([exam.connect(), media.connect()]);
    const answers = exam.db().collection('toeic_exam_answers'), attempts = exam.db().collection('toeic_exam_attempts'), files = media.db().collection('media_files');
    const oldAnswers = await answers.find({ selected_option: /^data:audio\//, recording_media_id: { $type: 'string' } }).toArray();
    const answerChanges = [], mediaChanges = [], attemptChanges = [], oldMedia = [], oldAttempts = [];
    const plans = new Map();
    for (const answer of oldAnswers) {
      const attempt = await attempts.findOne({ _id: answer.attempt_id });
      if (!attempt || attempt.is_submitting || !['SUBMITTED', 'EXPIRED'].includes(attempt.status)) throw new Error('Only settled attempts may be migrated');
      const row = await files.findOne({ _id: new ObjectId(answer.recording_media_id), user_id: attempt.user_id, is_active: true });
      if (!row || row.media_owner_type !== 'USER' || row.upload_quota_counted === false) throw new Error('Archived media ownership/quota cannot be verified');
      if (!row.storage_key.startsWith(`users/${attempt.user_id}/speaking/exam/`)) throw new Error('Unexpected archived recording namespace');
      const raw = Buffer.from(answer.selected_option.slice(answer.selected_option.indexOf(',') + 1), 'base64'), hash = sha(raw);
      const object = await s3.send(new GetObjectCommand({ Bucket: process.env.R2_BUCKET_NAME, Key: row.storage_key }), { abortSignal: AbortSignal.timeout(20000) });
      if (sha(Buffer.from(await object.Body.transformToByteArray())) !== hash || raw.length !== row.file_size_bytes) throw new Error('Archived recording does not match its original answer');
      const request = sha(`${attempt._id}\n${answer.question_id}\n${hash}`);
      const metadata = { recording_media_id: String(row._id), recording_storage_key: row.storage_key, recording_sha256: hash };
      answerChanges.push({ updateOne: { filter: { _id: answer._id, selected_option: answer.selected_option },
        update: { $set: { ...metadata, selected_option: row.storage_key } } } });
      oldMedia.push(row);
      mediaChanges.push({ updateOne: { filter: { _id: row._id, storage_key: row.storage_key, user_id: attempt.user_id, is_active: true },
        update: { $set: { user_content_type: 'SPEAKING_RECORDING', recording_source: 'EXAM', recording_request: request,
          recording_exercise: String(answer.question_id), recording_turn: 0, content_sha256: hash,
          recording_registered_at: row.created_at || new Date(), recording_quota_counted: true,
          upload_quota_counted: true, upload_quota_released: false, status: 'CONFIRMED', upload_state: 'READY', is_verified: true } } } });
      if (!plans.has(String(attempt._id))) { oldAttempts.push(attempt); plans.set(String(attempt._id), { attempt, refs: new Map() }); }
      plans.get(String(attempt._id)).refs.set(String(answer.question_id), { value: answer.selected_option, metadata, key: row.storage_key });
    }
    for (const { attempt, refs } of plans.values()) {
      const next = (attempt.interim_answers || []).map(answer => {
        const ref = refs.get(String(answer.question_id));
        return ref && answer.selected_option === ref.value ? { ...answer, ...ref.metadata, selected_option: ref.key } : answer;
      });
      attemptChanges.push({ updateOne: { filter: { _id: attempt._id, interim_answers: attempt.interim_answers, status: attempt.status,
        is_submitting: { $ne: true } }, update: { $set: { interim_answers: next } } } });
    }
    console.log(JSON.stringify({ answers: answerChanges.length, media: mediaChanges.length, attempts: attemptChanges.length, apply: process.argv.includes('--apply') }));
    if (!process.argv.includes('--apply') || !answerChanges.length) return;
    const dir = path.join(root, '.tmp/media-flow-verification', 'exam-adoption-' + new Date().toISOString().replace(/[:.]/g, '-'));
    fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'before.ejson'), ejson({ answers: oldAnswers, media: oldMedia, attempts: oldAttempts }));
    const m = await files.bulkWrite(mediaChanges, { ordered: true });
    if (m.matchedCount !== mediaChanges.length) throw new Error('Media changed concurrently; source answers preserved');
    const a = await answers.bulkWrite(answerChanges, { ordered: true });
    if (a.matchedCount !== answerChanges.length) throw new Error('Answer changed concurrently; see backup before retrying');
    const t = await attempts.bulkWrite(attemptChanges, { ordered: true });
    if (t.matchedCount !== attemptChanges.length) throw new Error('Attempt changed concurrently; see backup before retrying');
    const afterAnswers = await answers.find({ _id: { $in: oldAnswers.map(x => x._id) } }).toArray();
    for (const after of afterAnswers) {
      const before = oldAnswers.find(x => String(x._id) === String(after._id));
      for (const field of Object.keys(before)) if (!['selected_option', 'recording_media_id', 'recording_storage_key', 'recording_sha256'].includes(field) &&
        serialize(before[field]) !== serialize(after[field])) throw new Error('Non-media answer data changed concurrently');
    }
    for (const before of oldAttempts) {
      const after = await attempts.findOne({ _id: before._id });
      for (const field of Object.keys(before)) if (field !== 'interim_answers' && serialize(before[field]) !== serialize(after[field]))
        throw new Error('Non-media attempt data changed concurrently');
    }
    const result = { adopted_recordings: m.matchedCount, answers_changed: a.matchedCount, attempts_changed: t.matchedCount,
      scores_and_feedback_preserved: true, audio_answers_still_inline: await answers.countDocuments({ selected_option: /^data:audio\// }),
      audio_attempts_still_inline: await attempts.countDocuments({ 'interim_answers.selected_option': /^data:audio\// }) };
    fs.writeFileSync(path.join(dir, 'result.json'), JSON.stringify(result, null, 2)); console.log(JSON.stringify({ ...result, backup: dir }));
  } finally { await Promise.all([exam.close(), media.close()]); s3.destroy(); }
})().catch(error => { console.error(JSON.stringify({ error: error.name, message: error.message })); process.exitCode = 1; });
