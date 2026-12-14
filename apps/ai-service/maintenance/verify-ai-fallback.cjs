'use strict';
// node apps/ai-service/maintenance/verify-ai-fallback.cjs [--live]
// Uses synthetic content only. --live additionally calls the configured providers.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../../..');
require('dotenv').config({ path: path.join(root, '.env'), quiet: true });
require('ts-node').register({ project: path.join(root, 'tsconfig.json'), transpileOnly: true });
const ts = require('typescript'), options = ts.readConfigFile(path.join(root, 'tsconfig.json'), ts.sys.readFile).config.compilerOptions;
require('tsconfig-paths').register({ baseUrl: root, paths: options.paths });
require('reflect-metadata');
require('@nestjs/common').Logger.overrideLogger(false);
const { AiEngineService } = require('../src/services/ai-engine.service');
const { runWithRequestBudget } = require('../../../libs/common/src/utils/request-budget.util');
const realFetch = global.fetch, results = [];
const schema = { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'] };
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6r9sAAAAASUVORK5CYII=';
const imageParts = [{ text: 'Return JSON {"ok":true} if an image is attached.' }, { inlineData: { mimeType: 'image/png', data: png } }];
function setup({ provider = 'gemini', primary = 'primary-test-key', backup = 'backup-test-key', groq = 'groq-test-key', model = 'gemini-test', verifyModel = model, groqModel = 'test-groq', live = false } = {}) {
  const cooled = new Map(), permits = [], cooldowns = [];
  const limiter = {
    acquire: async (p, m, _tokens, signal, credential) => {
      const id = p + ':' + m + ':' + (credential || 'shared');
      permits.push({ provider: p, credential });
      if ((cooled.get(id) || 0) > Date.now()) {
        if (!live) throw new Error('AI_PROVIDER_COOLDOWN');
        await require('../../../libs/common/src/utils/request-budget.util').budgetDelay(cooled.get(id) - Date.now(), signal);
      }
      if (signal.aborted) throw new Error('REQUEST_BUDGET_EXHAUSTED');
      return { waitMs: 0, release: async () => {} };
    },
    cooldown: async (p, m, ms, credential) => { cooled.set(p + ':' + m + ':' + (credential || 'shared'), Date.now() + ms); cooldowns.push({ provider: p, credential }); },
  };
  const values = { gemini: { apiKey: primary, model, provider }, groq: { apiKey: groq, model: groqModel },
    AI_VERIFICATION_API_KEY: backup, AI_VERIFICATION_MODEL: verifyModel };
  const read = key => key.split('.').reduce((value, part) => value?.[part], values);
  const engine = new AiEngineService({ get: read, getOrThrow: read }, {}, {}, {}, limiter);
  engine.logger = { log() {}, warn() {}, error() {} };
  engine.getActiveProvider = async () => provider;
  const calls = [];
  if (!live) global.fetch = async (url, init) => {
    const target = new URL(url), body = JSON.parse(init.body);
    const key = target.hostname === 'api.groq.com' ? groq : target.searchParams.get('key');
    calls.push({ key, body, signal: init.signal });
    const answer = await engine.testResponse(key, body, init.signal);
    if (answer instanceof Response) return answer;
    if (typeof answer === 'number') return new Response('{}', { status: answer });
    return new Response(JSON.stringify(key === groq
      ? { choices: [{ message: { content: JSON.stringify(answer) }, finish_reason: 'stop' }] }
      : { candidates: [{ content: { parts: [{ text: JSON.stringify(answer) }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 4, totalTokenCount: 14 } }), { status: 200 });
  };
  return { engine, calls, permits, cooldowns, primary, backup, groq };
}
const completion = engine => engine.generateCompletion('Reply JSON {"ok":true}.', undefined, undefined, { response_schema: schema, max_tokens: 128 });
const multimodal = engine => engine.generateMultimodalCompletion(imageParts, undefined, { response_schema: schema, max_tokens: 128 });
const chat = engine => engine.generateChatResponse([{ role: 'user', content: 'Reply JSON {"ok":true}.' }]);
async function check(name, fn) {
  try { await fn(); results.push({ name, passed: true }); console.log('PASS: ' + name); }
  catch (error) { results.push({ name, passed: false }); console.log('FAIL: ' + name + ' (' + error.name + ')'); }
  finally { global.fetch = realFetch; }
}
async function units() {
  for (const [name, call] of [['text', completion], ['chat', chat], ['image/audio route', multimodal]]) {
    for (const status of [429, 503, 529, 401]) await check(name + ': primary HTTP ' + status + ' falls back to backup with isolated cooldown', async () => {
      const f = setup(); f.engine.testResponse = async key => key === f.primary ? status : { ok: true };
      const result = await runWithRequestBudget(Date.now() + 9000, () => call(f.engine));
      assert.equal(result.success, true); assert.deepEqual(f.calls.map(c => c.key), [f.primary, f.backup]);
      assert.equal(result.credential_fallback_used, true); assert.equal(result.fallback_used, false);
      if ([429, 503, 529].includes(status)) assert.notEqual(f.permits[0].credential, f.permits[1].credential);
    });
    await check(name + ': network failure reaches backup', async () => {
      const f = setup(); f.engine.testResponse = async key => { if (key === f.primary) throw new Error('ECONNRESET'); return { ok: true }; };
      assert.equal((await call(f.engine)).success, true); assert.deepEqual(f.calls.map(c => c.key), [f.primary, f.backup]);
    });
    await check(name + ': hung primary retains time for backup', async () => {
      const f = setup(); f.engine.testResponse = async (key, _body, signal) => {
        if (key !== f.primary) return { ok: true };
        return new Promise((_, reject) => { if (signal.aborted) reject(new Error('AbortError')); else signal.addEventListener('abort', () => reject(new Error('AbortError')), { once: true }); });
      };
      assert.equal((await runWithRequestBudget(Date.now() + 1200, () => call(f.engine))).success, true);
      assert.deepEqual(f.calls.map(c => c.key), [f.primary, f.backup]);
    });
  }
  for (const [name, call] of [['text', completion], ['chat', chat]]) await check(name + ': both Gemini keys unavailable reaches Groq', async () => {
    const f = setup(); f.engine.testResponse = async key => key === f.groq ? { ok: true } : 429;
    const result = await runWithRequestBudget(Date.now() + 9000, () => call(f.engine));
    assert.equal(result.success, true); assert.equal(result.provider, 'groq'); assert.equal(result.fallback_used, true);
    assert.deepEqual(f.calls.map(c => c.key), [f.primary, f.backup, f.groq]);
  });
  await check('binary media never falls back to text-only Groq', async () => {
    const f = setup(); f.engine.testResponse = async () => 503;
    assert.equal((await runWithRequestBudget(Date.now() + 9000, () => multimodal(f.engine))).success, false);
    assert.deepEqual(f.calls.map(c => c.key), [f.primary, f.backup]);
  });
  await check('text-only multimodal can fall back to Groq', async () => {
    const f = setup(); f.engine.testResponse = async key => key === f.groq ? { ok: true } : 429;
    const result = await runWithRequestBudget(Date.now() + 9000, () => f.engine.generateMultimodalCompletion([{ text: 'Reply JSON.' }]));
    assert.equal(result.success, true); assert.equal(result.provider, 'groq');
  });
  await check('verification prefers backup key then primary key', async () => {
    const f = setup(); f.engine.testResponse = async key => key === f.backup ? 429 : { ok: true };
    const result = await runWithRequestBudget(Date.now() + 9000, () => f.engine.generateCompletion('Verify JSON.', undefined, undefined, { use_verification_model: true }));
    assert.equal(result.success, true); assert.deepEqual(f.calls.map(c => c.key), [f.backup, f.primary]);
    assert.equal(result.credential_fallback_used, true); assert.equal(result.fallback_used, false);
  });
  await check('verification with media preserves original bytes when switching key', async () => {
    const f = setup(); f.engine.testResponse = async key => key === f.backup ? 503 : { ok: true };
    const result = await runWithRequestBudget(Date.now() + 9000, () => f.engine.generateMultimodalCompletion(imageParts, undefined, { use_verification_model: true }));
    assert.equal(result.success, true); assert.deepEqual(f.calls.map(c => c.key), [f.backup, f.primary]);
    assert.deepEqual(f.calls[0].body.contents, f.calls[1].body.contents);
  });
  await check('repeated request skips cooling primary and uses backup', async () => {
    const f = setup(); f.engine.testResponse = async key => key === f.primary ? 429 : { ok: true };
    assert.equal((await completion(f.engine)).success, true); assert.equal((await completion(f.engine)).success, true);
    assert.deepEqual(f.calls.map(c => c.key), [f.primary, f.backup, f.backup]);
  });
  await check('Groq primary timeout retains time for Gemini fallback', async () => {
    const f = setup({ provider: 'groq' }); f.engine.testResponse = async (key, _body, signal) => {
      if (key !== f.groq) return { ok: true };
      return new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('AbortError')), { once: true }));
    };
    assert.equal((await runWithRequestBudget(Date.now() + 1200, () => completion(f.engine))).success, true);
    assert.deepEqual(f.calls.map(c => c.key), [f.groq, f.primary]);
  });
  await check('caller cancellation stops all further provider calls', async () => {
    const f = setup(), controller = new AbortController();
    f.engine.testResponse = async () => { controller.abort(); throw new Error('AbortError'); };
    await assert.rejects(() => runWithRequestBudget(Date.now() + 9000, () => completion(f.engine), controller.signal));
    assert.equal(f.calls.length, 1);
  });
  await check('empty Gemini response continues to backup instead of reporting success', async () => {
    const f = setup(); f.engine.testResponse = async key => key === f.primary ? new Response(JSON.stringify({ candidates: [] })) : { ok: true };
    assert.equal((await completion(f.engine)).success, true); assert.deepEqual(f.calls.map(c => c.key), [f.primary, f.backup]);
  });
  await check('primary success uses a single provider call and accurate metadata', async () => {
    const f = setup(); f.engine.testResponse = async () => ({ ok: true });
    const result = await completion(f.engine); assert.equal(result.success, true); assert.equal(result.fallback_used, false); assert.equal(f.calls.length, 1);
  });
  await check('all providers fail without fabricating a grade or successful result', async () => {
    const f = setup(); f.engine.testResponse = async () => 503;
    const result = await runWithRequestBudget(Date.now() + 9000, () => completion(f.engine));
    assert.equal(result.success, false); assert.equal(result.json, undefined); assert.equal(result.text, '');
  });
  for (const target of ['backup', 'groq', 'dictionary']) await check('vocabulary generation uses shared fallback: ' + target, async () => {
    const { VocabularyGenerationService } = require('../src/services/vocabulary-generation.service');
    const f = setup();
    f.engine.testResponse = async key => key === f[target] ? { items: [{ definition_index: 1, definition_vi: 'kiểm tra', short_meaning_vi: 'kiểm tra', example_en: 'This is a test.', example_vi: 'Đây là bài kiểm tra.' }] } : 429;
    const service = new VocabularyGenerationService(f.engine);
    const result = await runWithRequestBudget(Date.now() + 9000, () => service.generateVocabularyContent({ word: 'test', cefr_level: 'A1', dictionary_data: { definitions: [{ part_of_speech: 'noun', definition_en: 'An examination.' }] } }));
    assert.equal(result.success, true); assert.equal(result.meanings[0].definition_en, 'An examination.');
    assert.equal(result.meanings[0].definition_vi, target === 'dictionary' ? '' : 'kiểm tra');
    assert.deepEqual(f.calls.map(c => c.key), target === 'backup' ? [f.primary, f.backup] : [f.primary, f.backup, f.groq]);
  });
  await check('audio fallback sends identical recording bytes to backup Gemini', async () => {
    const f = setup(); f.engine.testResponse = async key => key === f.primary ? 429 : { ok: true };
    const parts = [{ text: 'Evaluate synthetic recording.' }, { inlineData: { mimeType: 'audio/wav', data: Buffer.alloc(100).toString('base64') } }];
    assert.equal((await f.engine.generateMultimodalCompletion(parts)).success, true);
    assert.deepEqual(f.calls[0].body.contents, f.calls[1].body.contents);
  });
  await check('changing model reports model fallback while changing only key preserves grading confidence', async () => {
    const f = setup({ verifyModel: 'gemini-verifier' }); f.engine.testResponse = async (_key, body) =>
      body.generationConfig.thinkingConfig ? { ok: true } : 503;
    // Force both attempts on the base model to fail; the alternate model succeeds.
    const fetchMock = global.fetch;
    global.fetch = (url, init) => new URL(url).pathname.includes('gemini-verifier:') ? fetchMock(url, init) : Promise.resolve(new Response('{}', { status: 503 }));
    f.engine.testResponse = async () => ({ ok: true });
    const result = await runWithRequestBudget(Date.now() + 9000, () => completion(f.engine));
    assert.equal(result.success, true); assert.equal(result.fallback_used, true); assert.equal(result.credential_fallback_used, true);
  });
}
async function liveLimiter() {
  const { MongoClient } = require('mongodb'), { createHash, randomUUID } = require('node:crypto');
  const { AiProviderLimiterService } = require('../src/services/ai-provider-limiter.service');
  require('node:dns').setServers(['1.1.1.1', '8.8.8.8']);
  const mongo = new MongoClient(process.env.MONGODB_URI_AI, { serverSelectionTimeoutMS: 15000 });
  const scope = 'fallback-verification-' + randomUUID();
  const settings = { projectScope: scope, maxConcurrent: 2, maxWaiting: 8, requestsPerMinute: 100, inputTokensPerMinute: 10000 };
  const config = { get: key => key === 'gemini.admission' ? settings : undefined };
  const fingerprint = key => createHash('sha256').update(key).digest('hex');
  let id; const held = [];
  try {
    await mongo.connect(); const limiter = new AiProviderLimiterService({ db: mongo.db() }, config);
    id = limiter.id('gemini', 'verification-model');
    const first = await limiter.acquire('gemini', 'verification-model', 10, AbortSignal.timeout(3000), fingerprint('primary-fixture')); await first.release();
    await limiter.cooldown('gemini', 'verification-model', 30000, fingerprint('primary-fixture'));
    const backup = await limiter.acquire('gemini', 'verification-model', 10, AbortSignal.timeout(3000), fingerprint('backup-fixture')); held.push(backup);
    await assert.rejects(() => limiter.acquire('gemini', 'verification-model', 10, AbortSignal.timeout(180), fingerprint('primary-fixture')));
    const second = await limiter.acquire('gemini', 'verification-model', 10, AbortSignal.timeout(3000), fingerprint('another-fixture')); held.push(second);
    await assert.rejects(() => limiter.acquire('gemini', 'verification-model', 10, AbortSignal.timeout(180), fingerprint('third-fixture')));
    const state = await mongo.db().collection('ai_provider_admission').findOne({ _id: id });
    assert.equal(state.active.length, 2); assert.equal(state.waiting.length, 0); assert.equal(state.recent.length, 3);
    assert.equal(await mongo.db().collection('ai_provider_admission').countDocuments({ _id: id }), 1);
  } finally {
    for (const permit of held) await permit.release();
    if (id) await mongo.db().collection('ai_provider_admission').deleteOne({ _id: id });
    await mongo.close();
  }
}
async function liveProviders() {
  const env = require('dotenv').parse(fs.readFileSync(path.join(root, '.env')));
  const settings = { live: true, primary: (env.GEMINI_API_KEY || '').trim(), backup: (env.AI_VERIFICATION_API_KEY || '').trim(),
    groq: (env.GROQ_API_KEY || '').trim(), model: env.GEMINI_MODEL, verifyModel: env.AI_VERIFICATION_MODEL, groqModel: env.GROQ_MODEL };
  assert.ok(settings.primary && settings.backup && settings.primary !== settings.backup, 'Two distinct configured Gemini keys are required');
  const wav = Buffer.alloc(32044); wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(16000, 24);
  wav.writeUInt32LE(32000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(wav.length - 44, 40);
  const cases = [
    ['Live Gemini primary: text', 'primary', completion],
    ['Live Gemini backup: text after injected primary overload', 'backup', completion],
    ['Live Gemini verification: backup is called first', 'backup', engine => engine.generateCompletion('Reply JSON {"ok":true}.', undefined, undefined, { use_verification_model: true, response_schema: schema, max_tokens: 128 })],
    ['Live Gemini backup: image after injected primary overload', 'backup', multimodal],
    ['Live Gemini backup: audio after injected primary overload', 'backup', engine => engine.generateMultimodalCompletion([
      { text: 'This is a synthetic silent audio fixture. Return JSON {"ok":true} if audio was attached, without transcribing or grading.' },
      { inlineData: { mimeType: 'audio/wav', data: wav.toString('base64') } }], undefined, { response_schema: schema, max_tokens: 128 })],
    ['Live Groq: text after injected Gemini overload', 'groq', completion],
  ];
  const filter = process.argv.find(arg => arg.startsWith('--case='))?.slice(7);
  for (const [name, target, call] of cases.filter(([name]) => !filter || name.toLowerCase().includes(filter.toLowerCase()))) await check(name, async () => {
    const f = setup(settings), attempts = [];
    global.fetch = async (url, init) => {
      const parsed = new URL(url), isGroq = parsed.hostname === 'api.groq.com';
      const key = parsed.searchParams.get('key');
      const role = isGroq ? 'groq' : key === settings.primary ? 'primary' : 'backup';
      if (role !== target) return new Response('{}', { status: 429 });
      const response = await realFetch(url, init); attempts.push({ role, status: response.status }); return response;
    };
    const result = await runWithRequestBudget(Date.now() + 55000, () => call(f.engine));
    if (!result.success || !attempts.some(a => a.status === 200)) {
      console.log('Provider check: ' + JSON.stringify({ target, responses: attempts, success: result.success }));
      throw new Error('LIVE_PROVIDER_CHECK_FAILED');
    }
    assert.equal(result.json?.ok, true); assert.ok(attempts.every(a => a.role === target));
  });
}
(async () => {
  await units();
  if (process.argv.includes('--live')) {
    await check('Live MongoDB: cooldown isolates keys while project concurrency and rate counters stay shared; fixtures cleaned', liveLimiter);
    await liveProviders();
  }
  const dir = path.join(root, '.tmp/ai-fallback-verification'); fs.mkdirSync(dir, { recursive: true });
  const report = JSON.stringify({ verified_at: new Date(), live: process.argv.includes('--live'), results, passed: results.filter(r => r.passed).length, failed: results.filter(r => !r.passed).length }, null, 2);
  fs.writeFileSync(path.join(dir, 'result.json'), report);
  fs.writeFileSync(path.join(dir, process.argv.includes('--live') ? 'live-result.json' : 'unit-result.json'), report);
  console.log(JSON.stringify({ passed: results.filter(r => r.passed).length, failed: results.filter(r => !r.passed).length }));
  if (results.some(r => !r.passed)) process.exitCode = 1;
})().catch(error => { console.error(error.name); process.exitCode = 1; }).finally(() => { global.fetch = realFetch; });
