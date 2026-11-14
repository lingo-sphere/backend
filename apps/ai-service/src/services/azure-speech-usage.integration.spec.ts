import 'reflect-metadata';
import { createConnection, Connection } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { AzureSpeechUsageSchema } from '../schemas/azure-speech-usage.schema';
import { AzureSpeechUsageService, AzureUsageContext } from './azure-speech-usage.service';

jest.setTimeout(120000);
describe('Azure Speech usage evidence', () => {
  let mongo: MongoMemoryServer, db: Connection, rows: any, service: AzureSpeechUsageService;
  const context = (index = 1): AzureUsageContext => ({ execution_id: `execution-azure-${index}`, user_id: 'learner-one', request_id: 'grading-request-one', exercise_id: 'exercise-one', exercise_title: 'Dialogue at petrol station', exercise_type: 'SHORT_DIALOGUE', turn_number: 4, call_index: index, audio_sha256: 'a'.repeat(64), region: 'eastus', locale: 'en-US', mode: 'UNSCRIPTED', audio_duration_seconds: 30, estimated_rate_usd_per_hour: 1.3, learner_quota_log_id: 'one-parent-quota-log' });
  beforeAll(async () => {
    mongo = await MongoMemoryServer.create(); db = await createConnection(mongo.getUri()).asPromise();
    rows = db.model('AzureSpeechUsageTest', AzureSpeechUsageSchema); await rows.init();
    service = new AzureSpeechUsageService(rows, { get: () => undefined } as any);
  });
  afterAll(async () => { await db?.close(); await mongo?.stop(); });
  beforeEach(async () => { await rows.deleteMany({}); });

  it('records measured submitted seconds and estimated cost only after dispatch, without learner quota deductions', async () => {
    await service.begin(context());
    expect((await service.list({})).summary.provider_calls).toBe(0);
    await service.dispatched(context().execution_id);
    await service.finish(context().execution_id, { status: 'SUCCESS', provider_result_id: 'azure-result-one' });
    const result = await service.list({});
    expect(result.summary).toMatchObject({ total: 1, provider_calls: 1, audio_seconds_submitted: 30 });
    expect(result.items[0]).toMatchObject({ status: 'SUCCESS', request_id: context().request_id, turn_number: 4, learner_quota_log_id: 'one-parent-quota-log', provider_result_id: 'azure-result-one' });
    expect(result.summary.cost_usd_estimate).toBeCloseTo(30 / 3600 * 1.3);
    expect(result.items[0].completed_at).toBeInstanceOf(Date);
    expect(result.items[0]).not.toHaveProperty('quota_deducted');
  });
  it('keeps concurrent begin/dispatch/finish instrumentation idempotent', async () => {
    await Promise.all([service.begin(context()), service.begin(context())]);
    await Promise.all([service.dispatched(context().execution_id), service.dispatched(context().execution_id)]);
    await service.finish(context().execution_id, { status: 'SUCCESS' });
    expect(await service.finish(context().execution_id, { status: 'FAILED' })).toBeNull();
    const result = await service.list({}); expect(result.summary.provider_calls).toBe(1); expect(result.total).toBe(1); expect(result.items[0].status).toBe('SUCCESS');
    await expect(service.begin({ ...context(), audio_sha256: 'b'.repeat(64) })).rejects.toThrow('lần gọi khác');
  });
  it('binds an attempt only to matching learner, exercise and submission logs', async () => {
    const ctx = { ...context(), exercise_id: 'a'.repeat(24) }; await service.begin(ctx);
    const body = { request_id: ctx.request_id, exercise_id: ctx.exercise_id, attempt_id: 'b'.repeat(24) };
    expect((await service.bindAttempt('another-learner', body)).matched).toBe(0);
    expect((await service.bindAttempt(ctx.user_id, body)).matched).toBe(1);
    expect((await service.bindAttempt(ctx.user_id, { ...body, attempt_id: 'c'.repeat(24) })).matched).toBe(0);
    expect((await rows.findById(ctx.execution_id).lean()).attempt_id).toBe(body.attempt_id);
  });
  it('counts provider retries separately while preserving the same submission and parent quota ID', async () => {
    for (const index of [1, 2]) { await service.begin(context(index)); await service.dispatched(context(index).execution_id); await service.finish(context(index).execution_id, { status: index === 1 ? 'TIMED_OUT' : 'SUCCESS', error_code: 'TIMEOUT' }); }
    const result = await service.list({});
    expect(result.summary).toMatchObject({ provider_calls: 2, audio_seconds_submitted: 60, failed: 1 });
    expect(new Set(result.items.map(row => row.learner_quota_log_id)).size).toBe(1);
  });
  it('records cache hits with zero provider calls, seconds and cost', async () => {
    await service.begin(context()); await service.cacheHit(context().execution_id);
    expect(await service.dispatched(context().execution_id)).toBeNull();
    expect((await service.list({})).summary).toMatchObject({ total: 1, provider_calls: 0, cache_hits: 1, audio_seconds_submitted: 0, cost_usd_estimate: 0 });
  });
  it('does not collide when different learners have the same client submission ID', async () => {
    await service.begin(context());
    await service.begin({ ...context(), execution_id: 'execution-another-user', user_id: 'learner-two' });
    expect((await service.list({})).total).toBe(2);
  });
  it('does not mistake a local validation failure for audio sent to Azure', async () => {
    await service.begin(context()); await service.finish(context().execution_id, { status: 'FAILED', error_code: 'AUDIO_DECODE_FAILED' });
    expect((await service.list({})).summary).toMatchObject({ failed: 1, provider_calls: 0, audio_seconds_submitted: 0, cost_usd_estimate: 0 });
  });
  it('keeps unknown duration and rate null instead of inventing a zero', async () => {
    await service.begin({ ...context(), audio_duration_seconds: undefined, estimated_rate_usd_per_hour: undefined });
    await service.dispatched(context().execution_id); await service.finish(context().execution_id, { status: 'SUCCESS' });
    const result = await service.list({});
    expect(result.summary).toMatchObject({ unknown_audio_calls: 1, unknown_cost_calls: 1 });
    expect(result.items[0].audio_seconds_submitted).toBeNull(); expect(result.items[0].cost_usd_estimate).toBeNull();
  });
  it('filters full ISO timezones, mode and literal search, and summarizes every filtered page', async () => {
    for (const index of [1, 2]) { await service.begin({ ...context(index), exercise_title: 'Literal .* title' }); await service.dispatched(context(index).execution_id); }
    await service.begin({ ...context(3), exercise_title: 'A different exercise' }); await service.dispatched(context(3).execution_id);
    const date = '2026-11-13T12:00:00+07:00'; await rows.updateMany({}, { $set: { created_at: new Date(date) } }, { timestamps: false });
    const result = await service.list({ from: '2026-11-13T00:00:00+07:00', to: '2026-11-13T23:59:59.999+07:00', q: '.*', mode: 'UNSCRIPTED', status: 'SENT', page_size: '1' });
    expect(result.total).toBe(2); expect(result.items).toHaveLength(1); expect(result.summary.audio_seconds_submitted).toBe(60);
    expect((await service.list({ from: '2026-11-14T00:00:00+07:00' })).total).toBe(0);
  });
  it('rejects invalid filters and impossible dates', async () => {
    for (const query of [{ from: '2026-11-13' }, { from: '2026-02-30T00:00:00Z' }, { status: 'MADE_UP' }, { mode: 'ALL' }, { page_size: '1000' }, { q: 'x'.repeat(201) }, { status: [] }]) await expect(service.list(query as any)).rejects.toThrow();
  });
  it('never exposes keys, raw audio, transcripts or arbitrary SDK messages through the admin projection', async () => {
    await service.begin({ ...context(), api_key: 'DO_NOT_EXPOSE_KEY', audio_data: 'PRIVATE_AUDIO' } as any);
    await service.dispatched(context().execution_id);
    await service.finish(context().execution_id, { status: 'FAILED', error_code: 'https://provider.invalid?key=DO_NOT_EXPOSE_KEY' });
    await rows.collection.updateOne({ _id: context().execution_id }, { $set: { api_key: 'DO_NOT_EXPOSE_KEY', transcript: 'PRIVATE_TRANSCRIPT', audio_data: 'PRIVATE_AUDIO' } });
    const result = await service.list({});
    expect(JSON.stringify(result)).not.toMatch(/DO_NOT_EXPOSE|PRIVATE_AUDIO|PRIVATE_TRANSCRIPT/);
    expect(result.items[0].error_code).toBe('PROVIDER_ERROR');
    expect(result.integration_status).toBe('ADAPTER_IMPLEMENTED'); expect(result.credentials_configured).toBe(false);
  });
});
