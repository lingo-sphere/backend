/* Reconcile the configured MongoDB media registry with R2. Dry run by default.
 * Run from backend: node apps/media-service/maintenance/reconcile-media.cjs
 * Apply the reviewed plan: node .../reconcile-media.cjs --apply <plan-directory>
 * Add registry records only: append --register-only (no content edits/removals).
 * The plan contains the original BSON values needed to undo each DB mutation.
 * This utility never deletes R2 objects, learning content, answers, or grades.
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const root = path.resolve(__dirname, '../../..');
require('dotenv').config({ path: path.join(root, '.env'), quiet: true });
require('node:dns').setServers(['1.1.1.1', '8.8.8.8']);
const { MongoClient, ObjectId, BSON } = require('mongodb');
const { S3Client, ListObjectsV2Command, HeadObjectCommand } = require('@aws-sdk/client-s3');
const { EJSON } = BSON;
const names = ['MEDIA', 'VOCABULARY', 'COURSE', 'EXAM', 'PRACTICE', 'PROGRESS', 'USER', 'COMMUNITY'];
const clients = new Map();
const bucket = process.env.R2_BUCKET_NAME;
const s3 = new S3Client({ region: 'auto', endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY }, maxAttempts: 2 });
const sha = value => createHash('sha256').update(value).digest('hex');
const nowAge = value => Date.now() - new Date(value).getTime();
const serialize = value => EJSON.stringify(value, { relaxed: false });
const parse = value => EJSON.parse(value, { relaxed: false });
const target = () => sha(JSON.stringify([bucket, ...names.map(n => process.env[`MONGODB_URI_${n}`] || '')]));
const prefixes = /^(?:courses|vocabulary|audio|ipa|exam-audio|exam-question-audio|exam-question-image|practice|toeic_2025|users|comuniti)\//;
const publicHost = (() => { try { return new URL(process.env.R2_PUBLIC_URL).host; } catch { return ''; } })();
function normalize(value) {
  if (typeof value !== 'string' || !value.trim() || /^(data:|blob:)/i.test(value)) return null;
  let key = value.trim();
  if (/^https?:\/\//i.test(key)) {
    const u = new URL(key);
    const accountHost = `${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`;
    if (u.host !== publicHost && u.hostname !== accountHost && u.hostname !== `${bucket}.${accountHost}` &&
        !(['localhost', '127.0.0.1'].includes(u.hostname) && /\/media\/stream\//.test(u.pathname))) return null;
    key = decodeURIComponent(u.pathname);
  }
  key = key.replace(/^\/+/, '').replace(/^(?:api\/)?media\/stream\//, '');
  if (key.startsWith(`${bucket}/`)) key = key.slice(bucket.length + 1);
  return prefixes.test(key) ? key : null;
}
async function connect() {
  for (const n of names) {
    const uri = process.env[`MONGODB_URI_${n}`];
    if (!uri) continue;
    const client = new MongoClient(uri, { serverSelectionTimeoutMS: 15000 });
    clients.set(n, client); await client.connect();
  }
  if (!clients.has('MEDIA')) throw new Error('MEDIA database is not configured');
}
const collection = (db, name) => clients.get(db).db().collection(name);
async function inventory() {
  const objects = new Map(); let token;
  do {
    const page = await s3.send(new ListObjectsV2Command({ Bucket: bucket, MaxKeys: 1000, ContinuationToken: token }),
      { abortSignal: AbortSignal.timeout(20000) });
    for (const obj of page.Contents || []) if (!obj.Key.endsWith('/')) objects.set(obj.Key, obj);
    token = page.IsTruncated ? page.NextContinuationToken : undefined;
    if (page.IsTruncated && !token) throw new Error('Incomplete R2 inventory');
  } while (token);
  if (!objects.size) throw new Error('Refusing reconciliation against an empty bucket');
  return objects;
}
const fingerprint = objects => sha(JSON.stringify([...objects.values()].map(x => [x.Key, x.Size, x.ETag]).sort((a, b) => a[0].localeCompare(b[0]))));
async function head(key) {
  try { return await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }), { abortSignal: AbortSignal.timeout(15000) }); }
  catch (error) { if (error.$metadata?.httpStatusCode === 404) return null; throw error; }
}
async function pool(rows, fn, concurrency = 10) {
  let index = 0; await Promise.all(Array.from({ length: concurrency }, async () => { while (index < rows.length) await fn(rows[index++]); }));
}
const contentCollections = {
  MEDIA: ['audio_pronunciations', 'media_collection_files', 'media_collections'],
  VOCABULARY: ['vocabularies', 'grammar_points', 'grammar_examples', 'toeic_tips', 'ipa_symbols', 'flashcards', 'topics', 'review_sessions'],
  COURSE: ['courses', 'course_modules', 'course_lessons'],
  EXAM: ['toeic_exams', 'toeic_questions', 'toeic_passages', 'toeic_speaking_questions', 'toeic_writing_questions',
    'toeic_exam_versions', 'toeic_question_versions', 'toeic_import_questions', 'toeic_skills_exams', 'toeic_speaking_answers', 'toeic_writing_answers',
    'toeic_exam_answers', 'toeic_exam_attempts'],
  PRACTICE: ['practice_items', 'practice_questions', 'listening_exercises', 'listening_conversations', 'listening_talks',
    'listening_dictations', 'dictation_segments', 'listening_question_responses', 'blank_definitions', 'speaking_exercises',
    'speaking_attempts', 'speaking_recording_sessions', 'pronunciation_exercises', 'pronunciation_attempts', 'reading_passages',
    'reading_questions', 'writing_exercises', 'grammar_knowledge', 'phonetics_knowledge', 'practice_contexts', 'user_generated_content', 'practice_sessions'],
  PROGRESS: ['user_skill_submissions', 'course_test_sessions'],
  USER: ['user_profiles'],
  COMMUNITY: ['posts', 'comments', 'messages', 'chat_messages', 'chat_rooms', 'community_posts', 'community_comments'],
};
function mediaField(field, parent, col) {
  if (col === 'vocabularies' && !parent && ['us', 'uk'].includes(field)) return true;
  if (col === 'review_sessions' && /\.word$/.test(parent) && ['us', 'uk'].includes(field)) return true;
  if (col === 'pronunciation_exercises' && /(?:^|\.)minimal_pair$/.test(parent) && ['audio_a', 'audio_b'].includes(field)) return true;
  const normalizedField = field.replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase();
  if (/(?:^|_)(?:audio|image|video|thumbnail|file|media|recording|picture|attachment|avatar|cover|banner|document|resource|icon)(?:_|$)/.test(normalizedField) &&
      /(?:urls?|paths?|keys?|ids?|srcs?)(?:_(?:us|uk|au))?$/.test(normalizedField)) return true;
  return /^(?:url|src|path|storage_key|media_id)$/.test(field) && /(?:attachments|media|audio|image|video|resources)/i.test(parent);
}
function mimeFor(key, supplied) {
  const ext = key.split('.').pop().toLowerCase();
  const map = { mp3: 'audio/mpeg', wav: 'audio/wav', webm: 'audio/webm', ogg: 'audio/ogg', m4a: 'audio/mp4',
    mp4: 'video/mp4', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', svg: 'image/svg+xml',
    gif: 'image/gif', pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
  return supplied && supplied !== 'application/octet-stream' ? supplied : map[ext] || supplied || 'application/octet-stream';
}
function category(key) {
  if (key.startsWith('courses/')) return 'COURSE_MEDIA';
  if (/^(exam-|toeic_2025\/)/.test(key)) return 'EXAM_MEDIA';
  if (/^(audio\/vocabulary|vocabulary\/audio)\//.test(key)) return 'VOCABULARY_AUDIO';
  if (key.startsWith('ipa/')) return 'IPA_AUDIO';
  if (key.startsWith('vocabulary/grammar/')) return 'GRAMMAR_IMAGE';
  if (key.startsWith('vocabulary/toeic-tips/')) return 'TOEIC_TIP_IMAGE';
  return 'SYSTEM_MEDIA';
}
async function makePlan() {
  const objects = await inventory();
  const media = await collection('MEDIA', 'media_files').find({}).toArray();
  const byKey = new Map(), byId = new Map();
  for (const row of media) {
    const key = normalize(row.storage_key);
    if (!key) throw new Error(`Unrecognized registry key for ${row._id}`);
    if (byKey.has(key)) throw new Error('Duplicate normalized media storage key');
    byKey.set(key, row); byId.set(String(row._id), row);
  }
  const missing = media.filter(row => !objects.has(normalize(row.storage_key)) &&
    !row.recording_deleted_at && !row.recording_delete_token &&
    (row.status === 'CONFIRMED' || (row.status === 'TEMP' && row.created_at && nowAge(row.created_at) > 86400000)));
  await pool(missing, async row => { if (await head(normalize(row.storage_key))) throw new Error('R2 inventory changed; run again'); });
  const legacy = new Map();
  const legacyFile = path.join(root, 'scripts/media_db.media_files.json');
  if (fs.existsSync(legacyFile)) {
    for (const row of parse(fs.readFileSync(legacyFile, 'utf8'))) {
      if (row.storage_key && row._id) { legacy.set(String(row._id), row); }
    }
  }
  const inserts = [], patches = [], links = new Map();
  const now = new Date();
  await pool([...objects.values()].filter(obj => !byKey.has(obj.Key)), async obj => {
    const info = await head(obj.Key); if (!info) throw new Error('R2 object disappeared during planning');
    const old = [...legacy.values()].find(x => normalize(x.storage_key) === obj.Key && !byId.has(String(x._id)));
    const mime = mimeFor(obj.Key, info.ContentType);
    const row = { ...(old || {}), _id: old?._id || new ObjectId(), filename: old?.filename || obj.Key.split('/').pop(),
      storage_key: obj.Key, file_path: obj.Key, mime_type: mime, file_size_bytes: info.ContentLength,
      media_owner_type: 'SYSTEM', content_type: mime.startsWith('audio/') ? 'AUDIO' : mime.startsWith('image/') ? 'IMAGE' : mime.startsWith('video/') ? 'VIDEO' : 'DOCUMENT',
      user_content_type: old?.user_content_type || category(obj.Key), status: 'CONFIRMED', is_active: true, isDeleted: false,
      is_marked_for_deletion: false, is_verified: true, is_high_quality: old?.is_high_quality || false, usage_count: old?.usage_count || 0,
      original_uploaded_at: old?.original_uploaded_at || obj.LastModified, created_at: old?.created_at || obj.LastModified,
      updated_at: now, source: old?.source || 'R2_RECONCILIATION' };
    if (obj.Key.startsWith('users/')) { row.media_owner_type = 'USER'; row.user_id = obj.Key.split('/')[1]; }
    inserts.push(row); byKey.set(obj.Key, row); byId.set(String(row._id), row);
  });
  // Legacy minimal-pair seeds omit CEFR/directory segments. Adopt only an
  // unambiguous existing file with the exact same word filename and accent.
  const vocabularyAudioByName = new Map();
  for (const key of objects.keys()) {
    const m = key.match(/^(?:vocabulary\/audio\/en-(US|UK|AU)|audio\/vocabulary\/(us|uk|au))\/[ABC][12]\/[^/]+\/([^/]+\.mp3)$/);
    if (!m) continue;
    const name = `${(m[1] || m[2]).toLowerCase()}/${m[3]}`;
    if (!vocabularyAudioByName.has(name)) vocabularyAudioByName.set(name, new Set());
    vocabularyAudioByName.get(name).add(key);
  }
  const alias = key => {
    if (objects.has(key)) return key;
    const m = key.match(/^vocabulary\/audio\/en-(US|UK|AU)\/(.+)$/);
    const n = key.match(/^audio\/vocabulary\/(us|uk|au)\/(.+)$/);
    const alt = m ? `audio/vocabulary/${m[1].toLowerCase()}/${m[2]}` : n ? `vocabulary/audio/en-${n[1].toUpperCase()}/${n[2]}` : null;
    if (alt && objects.has(alt)) return alt;
    const flat = key.match(/^audio\/vocabulary\/(us|uk|au)\/([^/]+\.mp3)$/);
    const candidates = flat && vocabularyAudioByName.get(`${flat[1]}/${flat[2]}`);
    return candidates?.size === 1 ? [...candidates][0] : null;
  };
  let seen = 0, inlineAudio = 0, unknownIds = 0;
  for (const [db, cols] of Object.entries(contentCollections)) {
    if (!clients.has(db)) continue;
    const available = new Set((await clients.get(db).db().listCollections({}, { nameOnly: true }).toArray()).map(x => x.name));
    for (const col of cols.filter(c => available.has(c))) {
      for await (const doc of collection(db, col).find({})) {
        seen++; const changes = new Map();
        const change = (p, before, after) => changes.set(p, { path: p, before, ...(after !== undefined ? { after } : {}) });
        const registerLink = key => {
          if (!links.has(key)) links.set(key, new Map());
          links.get(key).set(`${db}.${col}:${doc._id}`, { db, collection: col, id: String(doc._id), active: doc.isDeleted !== true });
        };
        function resolve(value) {
          const id = value instanceof ObjectId ? String(value) : typeof value === 'string' && /^[a-f\d]{24}$/i.test(value) ? value : null;
          if (id) {
            const row = byId.get(id) || legacy.get(id);
            if (!row) return { unknownId: true };
            const key = normalize(row.storage_key), recovered = key && alias(key);
            if (!recovered) return { missing: true };
            return { key: recovered, id: byKey.get(recovered)._id };
          }
          const key = normalize(value); if (!key) return null;
          const recovered = alias(key); return recovered ? { key: recovered, id: byKey.get(recovered)._id } : { missing: true };
        }
        function visit(obj, parent = '') {
          if (!obj || typeof obj !== 'object' || obj instanceof ObjectId || obj instanceof Date || Buffer.isBuffer(obj)) return;
          for (const [field, value] of Object.entries(obj)) {
            const p = parent ? `${parent}.${field}` : field;
            if (typeof value === 'string' && value.startsWith('data:audio/')) { inlineAudio++; continue; }
            if (mediaField(field, parent, col) && (typeof value === 'string' || value instanceof ObjectId)) {
              const resolved = resolve(value);
              if (resolved?.missing) change(p, value);
              else if (resolved?.unknownId) { unknownIds++; }
              else if (resolved?.key) {
                registerLink(resolved.key);
                if (/(?:_ids?|Ids?)$/.test(field)) {
                  const wanted = value instanceof ObjectId ? resolved.id : String(resolved.id);
                  if (String(value) !== String(wanted)) change(p, value, wanted);
                } else if (normalize(value) !== resolved.key) change(p, value, resolved.key);
              }
            }
            if (Array.isArray(value) && mediaField(field, parent, col) && value.every(v => v == null || typeof v === 'string' || v instanceof ObjectId)) {
              let changed = false;
              const wanted = value.flatMap(v => {
                const resolved = resolve(v);
                if (resolved?.missing) { changed = true; return []; }
                if (resolved?.key) {
                  registerLink(resolved.key);
                  const next = /(?:_ids?|Ids?)$/.test(field) ? v instanceof ObjectId ? resolved.id : String(resolved.id)
                    : normalize(v) === resolved.key ? v : resolved.key;
                  if (String(v) !== String(next)) changed = true;
                  return [next];
                }
                return [v];
              });
              if (changed) change(p, value, wanted);
            } else if (value && typeof value === 'object') visit(value, p);
          }
          // Reconnect existing media-ID fields to a verified sibling URL/key.
          for (const [urlField, idField] of [['audio_url', 'audio_media_id'], ['image_url', 'image_media_id'],
            ['audio_url', 'recording_media_id'], ['recording_storage_key', 'recording_media_id'], ['audio_url', 'media_id']]) {
            if (!Object.prototype.hasOwnProperty.call(obj, idField) || !obj[urlField]) continue;
            const verified = resolve(obj[urlField]); if (!verified?.key) continue;
            const p = parent ? `${parent}.${idField}` : idField, value = obj[idField];
            if (String(value) !== String(verified.id)) change(p, value, value instanceof ObjectId ? verified.id : String(verified.id));
          }
        }
        visit(doc);
        if (changes.size) patches.push({ db, collection: col, id: doc._id,
          ...(doc.updated_at ? { updated_at: doc.updated_at } : {}), ...(Number.isInteger(doc.revision) ? { revision: doc.revision } : {}),
          changes: [...changes.values()] });
      }
    }
  }
  for (const row of inserts) {
    const refs = [...(links.get(row.storage_key)?.values() || [])];
    const active = refs.filter(x => x.active);
    if (active.length === 1) row.content_id = active[0].id;
    row.reconciled_reference_count = refs.length;
  }
  const summary = { r2Files: objects.size, registryBefore: media.length, registerFiles: inserts.length,
    removeMissingRegistryFiles: missing.length, scannedDocuments: seen, updateDocuments: patches.length,
    removeReferences: patches.reduce((n, p) => n + p.changes.filter(c => !Object.hasOwn(c, 'after')).length, 0),
    reconnectReferences: patches.reduce((n, p) => n + p.changes.filter(c => Object.hasOwn(c, 'after')).length, 0),
    registeredFilesLinkedToContent: inserts.filter(x => x.reconciled_reference_count > 0).length,
    inlineAudioFieldsPreserved: inlineAudio, unknownMediaIdsPreserved: unknownIds,
    byCollection: [...new Set(patches.map(p => `${p.db}.${p.collection}`))].map(name => ({ name,
      documents: patches.filter(p => `${p.db}.${p.collection}` === name).length })) };
  return { target: target(), inventory: fingerprint(objects), created_at: now, summary, inserts, missing, patches,
    links: Object.fromEntries([...links].map(([key, refs]) => [key, [...refs.values()]])) };
}
function savePlan(plan) {
  const dir = path.join(root, '.tmp/media-reconciliation', new Date().toISOString().replace(/[:.]/g, '-'));
  fs.mkdirSync(dir, { recursive: true });
  const data = serialize(plan); fs.writeFileSync(path.join(dir, 'plan.ejson'), data);
  fs.writeFileSync(path.join(dir, 'summary.json'), JSON.stringify(plan.summary, null, 2));
  fs.writeFileSync(path.join(dir, 'sha256'), sha(data));
  console.log(JSON.stringify({ planDirectory: dir, summary: plan.summary })); return dir;
}
async function applyPlan(dir) {
  const data = fs.readFileSync(path.join(dir, 'plan.ejson'), 'utf8');
  if (sha(data) !== fs.readFileSync(path.join(dir, 'sha256'), 'utf8')) throw new Error('Plan checksum mismatch');
  const plan = parse(data);
  if (plan.target !== target()) throw new Error('Plan targets a different DB/bucket configuration');
  if (plan.inventory !== fingerprint(await inventory())) throw new Error('R2 changed since dry run; generate a fresh plan');
  const result = { inserted: 0, updatedDocuments: 0, removedRegistryFiles: 0, conflicts: 0 };
  const files = collection('MEDIA', 'media_files');
  // Validate identifiers before adopting any R2 object.
  for (const row of plan.inserts) {
    const existing = await files.findOne({ $or: [{ _id: row._id }, { storage_key: row.storage_key }] });
    if (existing && (String(existing._id) !== String(row._id) || existing.storage_key !== row.storage_key)) throw new Error('Registry changed since planning');
  }
  if (plan.inserts.length) {
    const r = await files.bulkWrite(plan.inserts.map(row => ({ updateOne: { filter: { _id: row._id, storage_key: row.storage_key },
      update: { $setOnInsert: row }, upsert: true } })), { ordered: true }); result.inserted = r.upsertedCount;
    console.log(JSON.stringify({ registeredFiles: result.inserted }));
  }
  if (process.argv.includes('--register-only')) {
    fs.writeFileSync(path.join(dir, 'registered.json'), JSON.stringify({ completed_at: new Date(), ...result }, null, 2));
    console.log(JSON.stringify({ registrationOnly: true, result }));
    return;
  }
  const groups = new Map();
  for (const patch of plan.patches) {
    const group = `${patch.db}.${patch.collection}`; if (!groups.has(group)) groups.set(group, []); groups.get(group).push(patch);
  }
  for (const [name, rows] of groups) {
    const [db, col] = name.split('.');
    for (let i = 0; i < rows.length; i += 500) {
      const batch = rows.slice(i, i + 500);
      const operations = batch.map(p => {
        const filter = { _id: p.id }, set = {}, unset = {};
        if (p.updated_at) filter.updated_at = p.updated_at;
        if (p.revision !== undefined) filter.revision = p.revision;
        for (const c of p.changes) {
          filter[c.path] = c.before;
          if (Object.hasOwn(c, 'after')) set[c.path] = c.after; else unset[c.path] = '';
        }
        if (p.updated_at) set.updated_at = new Date();
        return { updateOne: { filter, update: { ...(Object.keys(set).length ? { $set: set } : {}),
          ...(Object.keys(unset).length ? { $unset: unset } : {}), ...(p.revision !== undefined ? { $inc: { revision: 1 } } : {}) } } };
      });
      const r = await collection(db, col).bulkWrite(operations, { ordered: true });
      result.updatedDocuments += r.matchedCount; result.conflicts += batch.length - r.matchedCount;
      if ((i + 500) % 10000 === 0) console.log(JSON.stringify({ collection: name, processed: i + batch.length }));
    }
    console.log(JSON.stringify({ appliedCollection: name, documents: rows.length }));
  }
  // Keep stale registry rows if concurrent content edits need another reconciliation pass.
  if (!result.conflicts) {
    for (const row of plan.missing) {
      if (await head(normalize(row.storage_key))) throw new Error('Missing object reappeared; registry deletion stopped');
      const filter = { _id: row._id, storage_key: row.storage_key };
      if (row.updated_at) filter.updated_at = row.updated_at;
      const r = await files.deleteOne(filter); result.removedRegistryFiles += r.deletedCount;
      if (!r.deletedCount) result.conflicts++;
    }
  }
  fs.writeFileSync(path.join(dir, 'applied.json'), JSON.stringify({ completed_at: new Date(), ...result }, null, 2));
  console.log(JSON.stringify({ result })); if (result.conflicts) process.exitCode = 2;
}
(async () => {
  try { await connect(); const index = process.argv.indexOf('--apply');
    if (index !== -1) { if (!process.argv[index + 1]) throw new Error('Supply a reviewed plan directory'); await applyPlan(path.resolve(process.argv[index + 1])); }
    else savePlan(await makePlan());
  } finally { await Promise.all([...clients.values()].map(c => c.close())); s3.destroy(); }
})().catch(error => { console.error(JSON.stringify({ error: error.name, message: String(error.message).replace(/mongodb(?:\+srv)?:\/\/\S+/g, '[redacted]') })); process.exitCode = 1; });
