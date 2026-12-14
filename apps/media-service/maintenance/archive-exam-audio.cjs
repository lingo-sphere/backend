/* Backfill existing inline exam recordings through MediaStorageService.uploadFile.
 * Keep selected_option intact for existing playback/grading clients.
 * Default is read-only; pass --apply to upload, verify bytes and attach media IDs.
 * No service listeners, consumers, schedulers or AI jobs are started.
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const root = path.resolve(__dirname, '../../..');
require('dotenv').config({ path: path.join(root, '.env'), quiet: true });
require('node:dns').setServers(['1.1.1.1', '8.8.8.8']);
require('ts-node').register({ transpileOnly: true, project: path.join(root, 'tsconfig.json') });
const ts = require('typescript');
const options = ts.readConfigFile(path.join(root, 'tsconfig.json'), ts.sys.readFile).config.compilerOptions;
require('tsconfig-paths').register({ baseUrl: path.resolve(root, options.baseUrl || '.'), paths: options.paths });
require('reflect-metadata');
const mongoose = require('mongoose');
const { MongoClient, BSON } = require('mongodb');
const { ConfigService } = require('@nestjs/config');
const { GetObjectCommand } = require('@aws-sdk/client-s3');
const { MediaStorageService } = require('../src/services/media-storage.service');
const { MediaQuotaService } = require('../src/services/media-quota.service');
const { MediaFileSchema } = require('../src/schemas/media-file.schema');
const { StorageQuotaSchema } = require('../src/schemas/storage-quota.schema');
const { MediaUploadLogSchema } = require('../src/schemas/media-upload-log.schema');
const { MediaUsageLogSchema } = require('../src/schemas/media-usage-log.schema');
const { speakingAudio } = require('../../../libs/common/src/utils/speaking-audio.util');
const sha = value => createHash('sha256').update(value).digest('hex');
(async () => {
  const exam = new MongoClient(process.env.MONGODB_URI_EXAM, { serverSelectionTimeoutMS: 15000 });
  let connection, storage, quota;
  try {
    await exam.connect();
    const answers = exam.db().collection('toeic_exam_answers');
    const rows = await answers.find({ selected_option: /^data:audio\// }).toArray();
    const attempts = new Map((await exam.db().collection('toeic_exam_attempts').find({ _id: { $in: rows.map(x => x.attempt_id) } }).toArray()).map(x => [String(x._id), x]));
    const prepared = rows.map(row => {
      const attempt = attempts.get(String(row.attempt_id));
      if (!attempt?.user_id) throw new Error('Recording owner cannot be resolved');
      const raw = speakingAudio({ audio_data: row.selected_option });
      return { row, userId: String(attempt.user_id), raw, hash: sha(raw.buffer) };
    });
    console.log(JSON.stringify({ recordings: rows.length, totalBytes: prepared.reduce((sum, p) => sum + p.raw.buffer.length, 0), apply: process.argv.includes('--apply') }));
    if (!process.argv.includes('--apply')) return;
    const dir = path.join(root, '.tmp/media-reconciliation', `exam-audio-${new Date().toISOString().replace(/[:.]/g, '-')}`);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'answers-before.ejson'), BSON.EJSON.stringify(rows, { relaxed: false }));
    connection = await mongoose.createConnection(process.env.MONGODB_URI_MEDIA, { serverSelectionTimeoutMS: 15000 }).asPromise();
    const files = connection.model('MediaFile', MediaFileSchema);
    const quotas = connection.model('StorageQuota', StorageQuotaSchema);
    const logs = connection.model('MediaUploadLog', MediaUploadLogSchema);
    const usage = connection.model('MediaUsageLog', MediaUsageLogSchema);
    const config = new ConfigService({ r2: { accountId: process.env.R2_ACCOUNT_ID, accessKeyId: process.env.R2_ACCESS_KEY_ID,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY, bucketName: process.env.R2_BUCKET_NAME, publicUrl: process.env.R2_PUBLIC_URL },
      gatewayUrl: process.env.API_GATEWAY_URL });
    quota = new MediaQuotaService(files, quotas, config);
    storage = new MediaStorageService(files, logs, usage, quota, config);
    const results = [];
    for (const p of prepared) {
      let media = await files.collection.findOne({ user_id: p.userId, user_content_type: 'EXAM_SPEAKING_RECORDING', content_id: String(p.row._id), is_active: true });
      if (!media) {
        const ext = p.raw.mime.includes('wav') ? 'wav' : p.raw.mime.includes('mpeg') ? 'mp3' : p.raw.mime.includes('mp4') || p.raw.mime.includes('m4a') ? 'm4a' : p.raw.mime.includes('ogg') ? 'ogg' : 'webm';
        const file = { originalname: `exam_${p.row._id}_${p.hash.slice(0, 12)}.${ext}`, mimetype: p.raw.mime, buffer: p.raw.buffer, size: p.raw.buffer.length };
        const uploaded = await storage.uploadFile(file, p.userId, { media_owner_type: 'USER', content_type: 'AUDIO',
          user_content_type: 'EXAM_SPEAKING_RECORDING', content_id: String(p.row._id), source_context: 'EXAM_SPEAKING_RECONCILIATION',
          folder: `users/${p.userId}/speaking/exam/${p.row.attempt_id}` }, 'STUDENT');
        media = await files.collection.findOne({ _id: uploaded.id });
      }
      if (!media) throw new Error('Media upload was not registered');
      const remote = await storage.s3Client.send(new GetObjectCommand({ Bucket: process.env.R2_BUCKET_NAME, Key: media.storage_key }), { abortSignal: AbortSignal.timeout(20000) });
      if (sha(Buffer.from(await remote.Body.transformToByteArray())) !== p.hash) throw new Error('Archived audio checksum does not match');
      const result = await answers.updateOne({ _id: p.row._id, selected_option: p.row.selected_option }, {
        $set: { recording_media_id: String(media._id), recording_storage_key: media.storage_key, recording_sha256: p.hash } });
      if (!result.matchedCount) throw new Error('Exam answer changed; original answer was preserved');
      results.push({ answer_id: String(p.row._id), media_id: String(media._id), storage_key: media.storage_key, sha256: p.hash });
      fs.writeFileSync(path.join(dir, 'archived.json'), JSON.stringify(results, null, 2));
    }
    const after = await answers.find({ _id: { $in: rows.map(x => x._id) } }).toArray();
    const originals = new Map(rows.map(x => [String(x._id), x]));
    for (const row of after) {
      const before = originals.get(String(row._id));
      for (const field of Object.keys(before)) {
        if (['recording_media_id', 'recording_storage_key', 'recording_sha256'].includes(field)) continue;
        if (BSON.EJSON.stringify(before[field]) !== BSON.EJSON.stringify(row[field])) throw new Error('Concurrent exam answer change detected');
      }
    }
    console.log(JSON.stringify({ archived: results.length, verifiedAudioChecksums: results.length, originalAnswersPreserved: true, backupDirectory: dir }));
  } finally { storage?.s3Client.destroy(); quota?.s3Client.destroy(); if (connection) await connection.close(); await exam.close(); }
})().catch(error => { console.error(JSON.stringify({ error: error.name, message: String(error.message).replace(/mongodb(?:\+srv)?:\/\/\S+/g, '[redacted]') })); process.exitCode = 1; });
