'use strict';
// No dotenv/bootstrap or application services: only the exact storage/database
// variables needed for the selected operation are read. No AI provider calls.
const fs = require('node:fs'), path = require('node:path'), readline = require('node:readline');
const assert = require('node:assert/strict'), crypto = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');
const mongoose = require('mongoose');
const { build, taxonomy, hash } = require('./content.cjs');
const option = name => process.argv.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const isMistakeTargetBatch = option('target') === 'mistakes';
const artifacts = path.resolve(option('artifacts') || (isMistakeTargetBatch ? '../practice-coverage-artifacts/mistake-targets' : '../practice-coverage-artifacts'));
const audioDir = path.join(artifacts, 'audio');
const manifestPath = path.join(artifacts, 'audio-manifest.json');
const batch = isMistakeTargetBatch ? 'mistake-targets-2026-12-16' : 'context-coverage-2026-12-16';
const collectionSchemas = { reading_passages: ['reading-passage', 'ReadingPassageSchema'], practice_items: ['practice-item', 'PracticeItemSchema'], speaking_exercises: ['speaking-exercise', 'SpeakingExerciseSchema'], writing_exercises: ['writing-exercise', 'WritingExerciseSchema'], listening_question_responses: ['listening-question-response', 'ListeningQuestionResponseSchema'], listening_conversations: ['listening-conversation', 'ListeningConversationSchema'], listening_talks: ['listening-talk', 'ListeningTalkSchema'], listening_dictations: ['dictation', 'ListeningDictationSchema'], dictation_segments: ['dictation-segment', 'DictationSegmentSchema'] };
function json(file) { return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); }
collectionSchemas.listening_exercises = ['listening-exercise', 'ListeningExerciseSchema'];
function save(file, data) { fs.mkdirSync(path.dirname(file), { recursive: true }); const pending = file + '.pending'; fs.writeFileSync(pending, JSON.stringify(data, null, 2)); fs.renameSync(pending, file); }
async function configuration(names) {
  const selected = new Set(names), result = {};
  for await (const line of readline.createInterface({ input: fs.createReadStream(path.resolve(__dirname, '../../../.env')), crlfDelay: Infinity })) {
    const equals = line.indexOf('=');
    if (equals < 0) continue;
    const name = line.slice(0, equals).trim();
    if (selected.has(name)) result[name] = line.slice(equals + 1).trim().replace(/^['"]|['"]$/g, '');
  }
  for (const name of names) assert.ok(result[name], `Missing required configuration: ${name}`);
  return result;
}
async function pool(rows, concurrency, fn) { let cursor = 0; const results = []; await Promise.all(Array.from({ length: Math.min(concurrency, rows.length) }, async () => { while (cursor < rows.length) { const i = cursor++; results[i] = await fn(rows[i], i); } })); return results; }
function child(command, args) { return new Promise((resolve, reject) => { const proc = spawn(command, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }); let errors = ''; proc.stderr.on('data', data => { errors += data; }); proc.on('error', reject); proc.on('close', code => code === 0 ? resolve() : reject(new Error(`Local speech task failed (${code}): ${errors.slice(-500)}`))); }); }
function readManifest() { return fs.existsSync(manifestPath) ? json(manifestPath) : { batch, engine: 'Windows System.Speech; Microsoft David Desktop / Microsoft Zira Desktop', generated_without_provider_api: true, assets: {} }; }
async function render(pack) {
  fs.mkdirSync(audioDir, { recursive: true });
  const manifest = readManifest();
  const remaining = pack.audio.filter(job => { const asset = manifest.assets[job.key]; return !asset || !fs.existsSync(path.join(audioDir, job.key + '.mp3')) || hash(fs.readFileSync(path.join(audioDir, job.key + '.mp3'))) !== asset.content_sha256; });
  const ffmpeg = require('@ffmpeg-installer/ffmpeg').path;
  let finished = pack.audio.length - remaining.length;
  console.log(JSON.stringify({ audioNeeded: pack.audio.length, audioAlreadyVerified: finished, renderLocal: remaining.length }));
  // Small resumable chunks prevent one interrupted run from losing hours of work.
  const chunks = []; for (let i = 0; i < remaining.length; i += 8) chunks.push(remaining.slice(i, i + 8));
  await pool(chunks, 4, async (chunk, index) => {
    const jobsFile = path.join(artifacts, `speech-jobs-${index}.json`);
    const jobs = chunk.map(job => ({ ...job, raw: path.join(audioDir, job.key + '.raw'), timing: path.join(audioDir, job.key + '.timing.json') }));
    // A crash may leave a complete raw buffer; preserve and finish it rather
    // than regenerate blindly. Partial buffers without timing are removed.
    const toRender = jobs.filter(job => !fs.existsSync(job.raw) || !fs.existsSync(job.timing));
    for (const job of toRender) if (fs.existsSync(job.raw)) fs.unlinkSync(job.raw);
    if (toRender.length) { save(jobsFile, toRender); await child('powershell.exe', ['-NoProfile', '-File', path.join(__dirname, 'audio.ps1'), '-JobsFile', jobsFile]); }
    for (const job of jobs) {
      const output = path.join(audioDir, job.key + '.mp3');
      const encoded = spawnSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 's16le', '-ar', '24000', '-ac', '1', '-i', job.raw, '-ar', '44100', '-codec:a', 'libmp3lame', '-b:a', '96k', output], { windowsHide: true, encoding: 'utf8', timeout: 60000 });
      assert.equal(encoded.status, 0, `Audio encoding failed: ${job.key}`);
      const decoded = spawnSync(ffmpeg, ['-hide_banner', '-i', output, '-f', 'null', '-'], { windowsHide: true, encoding: 'utf8', timeout: 60000 });
      assert.equal(decoded.status, 0, `Audio decode failed: ${job.key}`);
      assert.ok(!/Error while|Invalid data|Header missing|overread|corrupt/i.test(decoded.stderr), `Audio decode warning: ${job.key}`);
      const duration = decoded.stderr.match(/Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/); assert.ok(duration, 'Missing MP3 duration');
      const timing = json(job.timing), bytes = fs.readFileSync(output);
      const durationSeconds = Number(duration[1]) * 3600 + Number(duration[2]) * 60 + Number(duration[3]);
      assert.ok(timing.pcm_duration_seconds > 0 && durationSeconds > 0 && bytes.length > 400);
      assert.ok(Math.abs(durationSeconds - timing.pcm_duration_seconds) < 0.2, 'PCM/MP3 duration disagreement');
      manifest.assets[job.key] = { file: job.key + '.mp3', content_sha256: hash(bytes), bytes: bytes.length, duration_seconds: durationSeconds, timings: timing.timings, turns: job.turns };
      fs.unlinkSync(job.raw); fs.unlinkSync(job.timing); finished++;
    }
    // No await between editing manifest and atomic save: workers cannot overwrite
    // each other's entries in this process.
    save(manifestPath, manifest);
    if (fs.existsSync(jobsFile)) fs.unlinkSync(jobsFile);
    console.log(JSON.stringify({ audioVerified: finished, total: pack.audio.length }));
  });
}
let schemaModelsCache;
function models() {
  if (schemaModelsCache) return schemaModelsCache;
  require('ts-node').register({ transpileOnly: false }); require('tsconfig-paths/register');
  schemaModelsCache = Object.fromEntries(Object.entries(collectionSchemas).map(([collection, [file, exported]]) => {
    const schema = require(`../../../apps/practice-service/src/modules/core/schemas/${file}.schema.ts`)[exported];
    assert.ok(schema, `Missing schema: ${exported}`);
    return [collection, mongoose.models[`Coverage_${collection}`] || mongoose.model(`Coverage_${collection}`, schema)];
  }));
  return schemaModelsCache;
}
function materialize(pack, selection, manifest, requireAudio) {
  const schemaModels = models();
  const ids = new Set(taxonomy.contexts.map(c => c._id)), grammarIds = new Set(taxonomy.grammar.map(g => g._id));
  const selected = pack.items.filter(row => selection === 'all' || (selection === 'text' ? !row.collection.startsWith('listening_') && row.collection !== 'dictation_segments' && row.document.domain !== 'LISTENING' && !row.document._audio : row.collection.startsWith('listening_') || row.collection === 'dictation_segments' || row.document.domain === 'LISTENING' || row.document._audio));
  const documents = [];
  for (const row of selected) {
    const d = structuredClone(row.document), asset = d._audio ? manifest.assets[d._audio] : null;
    if (d._audio && !asset) { assert.ok(!requireAudio, `Audio missing: ${d.seed_key}`); continue; }
    if (asset) {
      const storageKey = `practice/context-coverage/audio/${d._audio}.mp3`;
      if (row.collection === 'speaking_exercises') {
        d.reference_media_id = hash('media:' + d._audio).slice(0, 24);
        assert.equal(d.source_text, asset.turns.map(t => t.text).join('\n'), 'Speaking reference text/audio mismatch');
      } else if (row.collection === 'dictation_segments') {
        const t = asset.timings[d._segment]; Object.assign(d, t);
        // Full-asset playback seeks to these PCM-derived segment positions.
        d.audio_segment_url = '';
        d.dictation_id = new mongoose.Types.ObjectId(d.dictation_id);
        const preview = d.blanks.reduceRight((text, blank) => text.slice(0, blank.start_char) + `[${'_'.repeat(blank.correct_answer.length)}]` + text.slice(blank.end_char), d.text);
        d.difficulty_preview = Object.fromEntries(['easy', 'medium', 'hard'].map(level => [level, { blanks_to_hide: d.blanks.map(b => b.blank_index), show_first_letter: level === 'easy', show_length: level !== 'hard', preview_text: preview, preview_text_with_hints: preview }]));
      } else {
        d.audio_url = storageKey;
        if (row.collection === 'listening_exercises') d.media_id = hash('media:' + d._audio).slice(0, 24);
        d.duration_seconds = asset.duration_seconds;
        if (row.collection === 'listening_question_responses') d.audio_duration_seconds = asset.duration_seconds;
        if (row.collection === 'listening_dictations') d.audio_media_id = hash('media:' + d._audio).slice(0, 24);
        if (row.collection === 'listening_conversations') d.segments = asset.turns.map((t, i) => ({ speaker: t.voice, text: t.text, ...asset.timings[i] }));
      }
    }
    assert.ok(!d.context_id || ids.has(d.context_id), `Invalid context: ${d.seed_key}`);
    assert.ok(!d.grammar_knowledge_id || grammarIds.has(d.grammar_knowledge_id), `Invalid grammar: ${d.seed_key}`);
    for (const q of d.questions || []) assert.ok(grammarIds.has(q.grammar_knowledge_id), 'Invalid question grammar');
    for (const g of d.target_grammar_knowledge_ids || []) assert.ok(grammarIds.has(g), 'Invalid target grammar');
    for (const blank of d.blanks || []) { assert.equal(d.text.slice(blank.start_char, blank.end_char), blank.correct_answer, 'Blank character boundary'); assert.equal(d.text.split(/\s+/)[blank.start_word], blank.correct_answer, 'Blank word boundary'); }
    if (['listening_conversations', 'listening_talks'].includes(row.collection)) {
      const enums = require('../../../apps/practice-service/src/modules/core/enums/listening.enums.ts');
      const allowed = Object.values(row.collection === 'listening_conversations' ? enums.Part3QuestionType : enums.Part4QuestionType);
      assert.equal(d.questions.length, 3);
      d.questions.forEach((q, i) => { assert.equal(q.question_index, i); assert.ok(allowed.includes(q.question_type), `Unsupported nested question type: ${d.seed_key}`); assert.equal(q.options.length, 4); });
    }
    const { _audio, _segment, ...content } = d;
    const model = new schemaModels[row.collection]({ ...content, _id: new mongoose.Types.ObjectId(d._id) });
    const err = model.validateSync(); assert.ok(!err, err ? `${d.seed_key}: ${err.message}` : '');
    if (row.collection === 'writing_exercises') {
      const { validateWritingTask } = require('../../../libs/common/src/utils/writing-grading.util.ts');
      validateWritingTask({ exercise_type: d.exercise_type, grading_standard: d.grading_standard, task_prompt: d.prompt_text, student_submission: d.reference_answer, reference_answer: d.reference_answer, source_text: d.source_text || '', writing_level: d.cefr_level, rubric: d.rubric, instruction: d.instruction_en, min_words: d.min_words, max_words: d.max_words, keywords: d.keywords, target_grammar_structures: d.target_grammar_structures });
    }
    documents.push({ collection: row.collection, document: { ...model.toObject(), seed_key: d.seed_key, seed_batch_id: batch } });
  }
  console.log(JSON.stringify({ selection, schemaDocumentsValidated: documents.length, schemaErrors: 0, audioPending: selected.length - documents.length }));
  return documents;
}
async function snapshotCoverage(db, pack, name) {
  const matrices = [], children = new Map();
  for (const c of taxonomy.contexts) { const a = children.get(c.parent_id) || []; a.push(c._id); children.set(c.parent_id, a); }
  const zeroBySkill = {}, levelCoverage = [];
  const resourceGroups = { READING: ['reading_passages'], SPEAKING: ['speaking_exercises'], WRITING: ['writing_exercises'], LISTENING: ['listening_exercises', 'listening_question_responses', 'listening_conversations', 'listening_talks', 'listening_dictations'], GRAMMAR: ['practice_items'] };
  for (const [skill, collections] of Object.entries(resourceGroups)) {
    const rows = (await Promise.all(collections.map(c => db.collection(c).aggregate([{ $match: { status: 'PUBLISHED', isDeleted: { $ne: true }, ...(skill === 'GRAMMAR' ? { domain: 'GRAMMAR' } : {}) } }, { $group: { _id: { context: '$context_id', level: '$cefr_level', topic: '$grammar_knowledge_id', type: c === 'reading_passages' ? '$reading_type' : '$exercise_type' }, count: { $sum: 1 } } }]).toArray()))).flat();
    const direct = new Map(); rows.forEach(r => { const id = String(r._id.context); direct.set(id, (direct.get(id) || 0) + r.count); matrices.push({ skill, context_id: id, level: r._id.level || null, topic: r._id.topic || null, type: r._id.type || null, count: r.count }); });
    const subtreeCount = (id, seen = new Set()) => { if (seen.has(id)) throw new Error('Context cycle'); const next = new Set([...seen, id]); const code = taxonomy.contexts.find(c => c._id === id)?.code; return (direct.get(id) || 0) + (direct.get(code) || 0) + (children.get(id) || []).reduce((n, child) => n + subtreeCount(child, next), 0); };
    zeroBySkill[skill] = taxonomy.contexts.filter(c => c.is_selectable !== false && (!c.domains?.length || c.domains.includes(skill)) && !subtreeCount(c._id)).map(c => c.code);
    // Keep explicit zero cells rather than declaring completeness from totals.
    // A reference target is informational; academic validity still needs review.
    const supportedLevels = skill === 'GRAMMAR' ? ['A1', 'A2', 'B1', 'B2', 'C1'] : ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
    for (const level of supportedLevels) {
      const levelDirect = new Map();
      for (const row of rows.filter(r => r._id.level === level)) { const key = String(row._id.context); levelDirect.set(key, (levelDirect.get(key) || 0) + row.count); }
      const countLevel = id => { const context = taxonomy.contexts.find(c => c._id === id); return (levelDirect.get(id) || 0) + (levelDirect.get(context?.code) || 0) + (children.get(id) || []).reduce((n, child) => n + countLevel(child), 0); };
      for (const c of taxonomy.contexts.filter(c => c.is_selectable !== false && (!c.domains?.length || c.domains.includes(skill)))) {
        const count = countLevel(c._id), target = skill === 'GRAMMAR' ? 20 : 15;
        levelCoverage.push({ skill, context: c.code, context_id: c._id, level, count, reference_target: target, shortfall: Math.max(0, target - count), status: count === 0 ? 'Empty' : count < target ? 'Insufficient' : 'QuantityMetNeedsQualityReview' });
      }
    }
  }
  save(path.join(artifacts, `coverage-${name}.json`), { database: db.databaseName, captured_at: new Date(), contexts: taxonomy.contexts.length, leafContexts: pack.coverage.length, zeroBySkill, matrix: matrices, levelCoverage, packageLimitations: pack.limitations });
  console.log(JSON.stringify({ coverage: name, selectableContexts: taxonomy.contexts.length, emptyContextsBySkill: Object.fromEntries(Object.entries(zeroBySkill).map(([k, v]) => [k, v.length])) }));
}
async function verifyDatabase(db, pack, selection, manifest) {
  const expected = materialize(pack, selection, manifest, selection !== 'text');
  const grouped = new Map();
  for (const row of expected) { const a = grouped.get(row.collection) || []; a.push(row.document); grouped.set(row.collection, a); }
  const found = new Map(); let checked = 0;
  const schemas = models();
  for (const [collection, docs] of grouped) {
    const actual = await db.collection(collection).find({ seed_batch_id: batch, seed_key: { $in: docs.map(d => d.seed_key) } }).toArray();
    assert.equal(actual.length, docs.length, `Batch record count: ${collection}`);
    const map = new Map(actual.map(d => [d.seed_key, d])); assert.equal(map.size, actual.length, 'Duplicate seed key');
    for (const d of docs) {
      const row = map.get(d.seed_key); assert.ok(row, `Missing record ${d.seed_key}`); assert.equal(row.status, 'PUBLISHED', `Unpublished ${d.seed_key}`); assert.equal(row.isDeleted, false); assert.equal(String(row._id), String(d._id));
      const error = new schemas[collection](row).validateSync(); assert.ok(!error, `Stored schema ${d.seed_key}`);
      if (row.domain === 'READING' || row.domain === 'GRAMMAR' || row.domain === 'LISTENING' && collection === 'practice_items') {
        const q = row.question_data; assert.ok(q.options.find(o => o.key === q.correct_answer)?.is_correct, 'Stored answer mismatch'); assert.equal(q.options.filter(o => o.is_correct).length, 1); assert.ok(q.explanation && q.explanation_vi, 'Stored explanation missing');
      }
      checked++;
    }
    found.set(collection, map);
  }
  const byStoredId = collection => new Map([...(found.get(collection)?.values() || [])].map(d => [String(d._id), d]));
  const passages = byStoredId('reading_passages'), dictations = byStoredId('listening_dictations');
  const listeningParents = new Map(['listening_exercises', 'listening_question_responses', 'listening_conversations', 'listening_talks'].flatMap(c => [...byStoredId(c)]));
  const children = new Map();
  for (const row of found.get('practice_items')?.values() || []) {
    const parent = row.domain === 'READING' ? row.passage_id : row.domain === 'LISTENING' ? row.listening_exercise_id : null;
    if (!parent) continue;
    assert.ok((row.domain === 'READING' ? passages : listeningParents).has(String(parent)), 'Orphan question');
    const a = children.get(String(parent)) || []; a.push(row); children.set(String(parent), a);
  }
  for (const p of passages.values()) assert.equal(children.get(String(p._id))?.length, pack.items.filter(r => r.collection === 'practice_items' && r.document.domain === 'READING' && String(r.document.passage_id) === String(p._id)).length, 'Reading question count');
  for (const p of listeningParents.values()) assert.equal(children.get(String(p._id))?.length, p.toeic_part <= 2 ? 1 : 3, 'Listening question count');
  const segments = found.get('dictation_segments');
  for (const row of segments?.values() || []) { assert.ok(dictations.has(String(row.dictation_id)), 'Orphan segment'); for (const b of row.blanks) assert.equal(row.text.slice(b.start_char, b.end_char), b.correct_answer, 'Stored blank offset'); }
  for (const d of dictations.values()) assert.equal([...segments.values()].filter(s => String(s.dictation_id) === String(d._id)).length, d.total_segments, 'Segment count');
  console.log(JSON.stringify({ databaseVerification: 'PASS', selection, checkedRecords: checked, duplicateSeedKeys: 0, orphanReferences: 0, schemaErrors: 0 }));
}
async function verifyMedia(practiceDb, mediaDb, pack, manifest) {
  const rows = await mediaDb.collection('media_files').find({ seed_batch_id: batch }).toArray();
  assert.equal(rows.length, pack.audio.length, 'Media count mismatch');
  const byId = new Map(rows.map(row => [String(row._id), row]));
  const byKey = new Map(rows.map(row => [row.storage_key, row]));
  assert.equal(byKey.size, rows.length, 'Duplicate media storage key');
  const { MediaFileSchema } = require('../../../apps/media-service/src/schemas/media-file.schema.ts');
  const Model = mongoose.models.CoverageMedia || mongoose.model('CoverageMedia', MediaFileSchema);
  for (const job of pack.audio) {
    const row = byId.get(hash('media:' + job.key).slice(0, 24)), asset = manifest.assets[job.key]; assert.ok(row, 'Missing media record');
    assert.equal(row.storage_key, `practice/context-coverage/audio/${job.key}.mp3`); assert.equal(row.status, 'CONFIRMED'); assert.equal(row.is_active, true); assert.equal(row.isDeleted, false); assert.equal(row.is_marked_for_deletion, false); assert.equal(row.content_sha256, asset.content_sha256); assert.equal(row.file_size_bytes, asset.bytes); assert.ok(row.duration_seconds > 0);
    assert.ok(!new Model(row).validateSync(), 'Media schema mismatch');
  }
  let references = 0;
  for (const collection of ['listening_exercises', 'listening_question_responses', 'listening_conversations', 'listening_talks', 'listening_dictations', 'speaking_exercises']) {
    const docs = await practiceDb.collection(collection).find({ seed_batch_id: batch }).toArray();
    for (const d of docs) {
      if (collection === 'speaking_exercises' && !d.reference_media_id) continue;
      const media = d.reference_media_id || d.audio_media_id || d.media_id ? byId.get(String(d.reference_media_id || d.audio_media_id || d.media_id)) : byKey.get(d.audio_url);
      assert.ok(media, `Unresolved media: ${d.seed_key}`);
      if (d.audio_url) assert.equal(d.audio_url, media.storage_key, 'Media ID/storage key mismatch');
      references++;
    }
  }
  console.log(JSON.stringify({ mediaVerification: 'PASS', confirmedAudio: rows.length, resolvedExerciseAudioReferences: references, missingMedia: 0, mediaSchemaErrors: 0 }));
}
async function upload(pack, manifest, mediaDb, config) {
  const { S3Client, PutObjectCommand, HeadObjectCommand } = require('@aws-sdk/client-s3');
  const s3 = new S3Client({ region: 'auto', endpoint: `https://${config.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, credentials: { accessKeyId: config.R2_ACCESS_KEY_ID, secretAccessKey: config.R2_SECRET_ACCESS_KEY } });
  const mediaIds = pack.audio.map(job => new mongoose.Types.ObjectId(hash('media:' + job.key).slice(0, 24)));
  const mediaBackup = { database: mediaDb.databaseName, operation: 'context-coverage-content-addressed-media', batch, plannedIds: mediaIds, existing: await mediaDb.collection('media_files').find({ _id: { $in: mediaIds } }).toArray() };
  const backupPath = path.join(artifacts, 'backups', `media-${crypto.randomUUID()}.json`);
  fs.mkdirSync(path.dirname(backupPath), { recursive: true }); fs.writeFileSync(backupPath, require('bson').EJSON.stringify(mediaBackup), { flag: 'wx' });
  let completed = 0;
  await pool(pack.audio, 12, async job => {
    const asset = manifest.assets[job.key]; assert.ok(asset, 'Missing verified local audio');
    assert.equal(hash(JSON.stringify(asset.turns)), job.key, 'Audio manifest/source mismatch');
    const buffer = fs.readFileSync(path.join(audioDir, asset.file)); assert.equal(hash(buffer), asset.content_sha256); assert.equal(buffer.length, asset.bytes);
    const storageKey = `practice/context-coverage/audio/${job.key}.mp3`, _id = new mongoose.Types.ObjectId(hash('media:' + job.key).slice(0, 24));
    const found = await mediaDb.collection('media_files').findOne({ _id });
    if (found) { assert.equal(found.storage_key, storageKey); assert.equal(found.content_sha256, asset.content_sha256); assert.equal(found.status, 'CONFIRMED'); assert.equal(found.is_active, true); }
    else {
      await s3.send(new PutObjectCommand({ Bucket: config.R2_BUCKET_NAME, Key: storageKey, Body: buffer, ContentType: 'audio/mpeg', CacheControl: 'public, max-age=31536000, immutable' }));
      const head = await s3.send(new HeadObjectCommand({ Bucket: config.R2_BUCKET_NAME, Key: storageKey })); assert.equal(head.ContentLength, buffer.length);
      const references = pack.items.filter(row => row.document._audio === job.key && row.collection !== 'dictation_segments').length;
      await mediaDb.collection('media_files').updateOne({ _id }, { $setOnInsert: { _id, storage_key: storageKey, file_path: storageKey, filename: asset.file, mime_type: 'audio/mpeg', file_size_bytes: buffer.length, duration_seconds: asset.duration_seconds, content_sha256: asset.content_sha256, media_owner_type: 'SYSTEM', content_type: 'AUDIO', source: 'PRACTICE_AUDIO', status: 'CONFIRMED', upload_state: 'READY', is_active: true, is_verified: true, is_high_quality: false, isDeleted: false, is_marked_for_deletion: false, upload_auto_confirm: true, upload_quota_counted: false, usage_count: references, seed_batch_id: batch, alt_text_en: job.turns.map(t => t.text).join(' ').slice(0, 200), created_at: new Date(), updated_at: new Date() } }, { upsert: true });
    }
    completed++; if (completed % 100 === 0 || completed === pack.audio.length) console.log(JSON.stringify({ r2AudioConfirmed: completed, total: pack.audio.length }));
  });
}
async function apply(db, docs, selection) {
  assert.equal(option('confirm-database'), db.databaseName, 'Explicit database confirmation required');
  const runId = crypto.randomUUID(), backup = { database: db.databaseName, operation: 'context-coverage-insert-only', batch, runId, selection, planned: {}, existing: {} };
  const groups = new Map(); for (const row of docs) { const a = groups.get(row.collection) || []; a.push(row.document); groups.set(row.collection, a); }
  const newGroups = new Map(); let planned = 0;
  for (const [collection, rows] of groups) {
    const old = await db.collection(collection).find({ seed_key: { $in: rows.map(r => r.seed_key) } }).toArray();
    const found = new Map(old.map(r => [r.seed_key, r]));
    for (const r of rows) if (found.has(r.seed_key)) { assert.equal(String(found.get(r.seed_key)._id), String(r._id), 'Existing seed key ID mismatch'); assert.equal(found.get(r.seed_key).seed_batch_id, batch); }
    const missing = rows.filter(r => !found.has(r.seed_key));
    newGroups.set(collection, missing); planned += missing.length;
    backup.planned[collection] = missing.map(r => r.seed_key); backup.existing[collection] = old;
  }
  console.log(JSON.stringify({ mode: 'APPLY_INSERT_ONLY', selection, plannedNewRecords: planned, existingUntouched: docs.length - planned }));
  if (!planned) return;
  const file = path.join(artifacts, 'backups', `${selection}-${runId}.json`);
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, require('bson').EJSON.stringify(backup), { flag: 'wx' });
  try {
    for (const [collection, rows] of newGroups) {
      for (let i = 0; i < rows.length; i += 500) await db.collection(collection).bulkWrite(rows.slice(i, i + 500).map(r => ({ updateOne: { filter: { _id: r._id }, update: { $setOnInsert: { ...r, status: 'DRAFT', seed_import_run_id: runId, created_at: new Date(), updated_at: new Date() } }, upsert: true } })), { ordered: true });
      const inserted = await db.collection(collection).countDocuments({ seed_import_run_id: runId }); assert.equal(inserted, rows.length, 'Insert count mismatch');
    }
    // All linked records exist before any new parent becomes visible.
    for (const collection of ['practice_items', 'dictation_segments', ...newGroups.keys()]) {
      if (!newGroups.has(collection)) continue;
      await db.collection(collection).updateMany({ seed_import_run_id: runId, seed_batch_id: batch, status: 'DRAFT' }, { $set: { status: 'PUBLISHED', updated_at: new Date() } });
    }
    console.log(JSON.stringify({ selection, insertedAndPublished: planned, backup: file, overwrites: 0 }));
  } catch (error) {
    for (const collection of newGroups.keys()) await db.collection(collection).updateMany({ seed_import_run_id: runId, seed_batch_id: batch }, { $set: { status: 'DRAFT', updated_at: new Date() } });
    throw error;
  }
}
async function main() {
  const pack = isMistakeTargetBatch ? require('./mistake-targets.cjs').build() : build();
  if (process.argv.includes('--prepare')) {
    save(path.join(artifacts, 'package.json'), pack);
    console.log(JSON.stringify({ preparedTargets: pack.coverage.length, sourceContexts: taxonomy.contexts.length, records: pack.items.length, audioJobs: pack.audio.length }));
  }
  if (process.argv.includes('--render-audio')) { await render(pack); return; }
  const manifest = readManifest();
  const selection = option('only') || 'text'; assert.ok(['text', 'listening', 'all'].includes(selection));
  const docs = materialize(pack, selection, manifest, process.argv.includes('--apply') && selection !== 'text');
  if (!process.argv.includes('--audit-db') && !process.argv.includes('--apply') && !process.argv.includes('--verify') && !option('rollback')) return;
  const names = ['MONGODB_URI_PRACTICE'];
  if (process.argv.includes('--apply') && selection !== 'text') names.push('MONGODB_URI_MEDIA', 'R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET_NAME');
  else if (process.argv.includes('--verify') && selection !== 'text') names.push('MONGODB_URI_MEDIA');
  const config = await configuration(names);
  const conn = await mongoose.createConnection(config.MONGODB_URI_PRACTICE, { serverSelectionTimeoutMS: 15000, appName: 'context-coverage-controlled-import' }).asPromise(); let media;
  try {
    const db = conn.db; console.log(JSON.stringify({ database: db.databaseName, writesRequested: process.argv.includes('--apply') }));
    if (option('rollback')) {
      assert.equal(option('confirm-database'), db.databaseName);
      const saved = require('bson').EJSON.parse(fs.readFileSync(path.resolve(option('rollback')), 'utf8'));
      assert.equal(saved.database, db.databaseName); assert.equal(saved.operation, 'context-coverage-insert-only');
      for (const collection of Object.keys(saved.planned)) { assert.ok(collectionSchemas[collection]); await db.collection(collection).updateMany({ seed_import_run_id: saved.runId, seed_batch_id: batch }, { $set: { status: 'DRAFT', updated_at: new Date() } }); }
      console.log(JSON.stringify({ rollback: 'DRAFT', deletes: 0, historyPreserved: true })); return;
    }
    // Live IDs must match the audited taxonomy, not an inferred context mapping.
    const liveContexts = await db.collection('practice_contexts').find({ isDeleted: { $ne: true }, status: 'ACTIVE' }).project({ code: 1 }).toArray();
    const liveMap = new Map(liveContexts.map(r => [String(r._id), r.code]));
    for (const c of taxonomy.contexts) assert.equal(liveMap.get(c._id), c.code, 'Live taxonomy has changed; re-audit first');
    const liveGrammar = new Set((await db.collection('grammar_knowledge').find({ isDeleted: { $ne: true }, status: 'ACTIVE' }).project({ _id: 1 }).toArray()).map(r => String(r._id)));
    for (const g of taxonomy.grammar) assert.ok(liveGrammar.has(g._id), 'Grammar topic missing');
    if (process.argv.includes('--audit-db')) await snapshotCoverage(db, pack, 'before');
    if (process.argv.includes('--verify')) {
      await verifyDatabase(db, pack, selection, manifest);
      if (selection !== 'text') { media = await mongoose.createConnection(config.MONGODB_URI_MEDIA, { autoCreate: false, autoIndex: false }).asPromise(); await verifyMedia(db, media.db, pack, manifest); }
      await snapshotCoverage(db, pack, `verified-${selection}`);
    }
    if (process.argv.includes('--apply')) {
      assert.equal(db.databaseName, 'practice_db'); assert.equal(option('confirm-database'), db.databaseName);
      if (selection !== 'text') { media = await mongoose.createConnection(config.MONGODB_URI_MEDIA).asPromise(); await upload(pack, manifest, media.db, config); }
      await apply(db, docs, selection);
      const cache = await configuration(['REDIS_URL']); const Redis = require('ioredis'), redis = new Redis(cache.REDIS_URL, { maxRetriesPerRequest: 1, connectTimeout: 5000, retryStrategy: null });
      try { await redis.incr('practice:contexts:list_ver'); let cursor = '0'; do { const page = await redis.scan(cursor, 'MATCH', 'practice:cache:*', 'COUNT', 500); cursor = page[0]; if (page[1].length) await redis.del(...page[1]); } while (cursor !== '0'); console.log('Practice cache invalidated.'); } finally { redis.disconnect(); }
      await snapshotCoverage(db, pack, `after-${selection}`);
    }
  } finally { await conn.close(); if (media) await media.close(); }
}
module.exports = { configuration, materialize, snapshotCoverage, readManifest, verifyDatabase };
if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });
