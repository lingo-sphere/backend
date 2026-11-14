import 'reflect-metadata';
import { Connection, createConnection } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { AiPremiumAccessLog, AiPremiumAccessLogSchema, AiUserQuota, AiUserQuotaSchema } from '../schemas/ai-user-quota.schema';
import { AiQuotaService } from './ai-quota.service';
import { AiAuditService } from './ai-audit.service';
import { aiAuditQuery } from './ai-audit-query';

jest.setTimeout(120000);
describe('AI audit evidence in isolated MongoDB', () => {
  let mongo: MongoMemoryServer, db: Connection, logs: any, quotas: any, quota: AiQuotaService, audit: AiAuditService;
  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    db = await createConnection(mongo.getUri()).asPromise();
    logs = db.model(AiPremiumAccessLog.name, AiPremiumAccessLogSchema);
    quotas = db.model(AiUserQuota.name, AiUserQuotaSchema);
    quota = new AiQuotaService(quotas, logs, {} as any, {} as any);
    audit = new AiAuditService(logs);
    jest.spyOn(quota, 'getFreeTierLimits').mockResolvedValue({ chat_messages_limit: 5, context_token_limit: 1000, translation_quota_monthly: 5, evaluation_quota_monthly: 15 });
  });
  afterAll(async () => { await db?.close(); await mongo?.stop(); });
  beforeEach(async () => { await logs.deleteMany({}); await quotas.deleteMany({}); });
  async function learner(overrides: Record<string, unknown> = {}) {
    const document = await quotas.create({ user_id: 'learner', plan_type: 'FREE', is_premium: false, has_ai_evaluation: true,
      evaluation_quota_monthly: 15, evaluation_used_monthly: 0, monthly_cost_used: 0, ...overrides });
    jest.spyOn(quota, 'getOrCreateUserQuota').mockImplementation(async () => quotas.findById(document._id));
    return document;
  }
  it('records actual deduction and correlates model result to the exact exercise access', async () => {
    await learner();
    const a = await quota.checkAndDeductQuota('learner', 'EVALUATION', 0.003, 'PRACTICE', 'request-a', { exercise_id: 'exercise-a', evaluation_type: 'WRITING' });
    expect(a.limit).toBe(15);
    const b = await quota.checkAndDeductQuota('learner', 'EVALUATION', 0.003, 'PRACTICE', 'request-b', { exercise_id: 'exercise-b' });
    await quota.recordExecution(a.accessLogId, { model: 'actual-model', success: true, input_tokens: 120, output_tokens: 30, cost_usd: 0.001, processing_time_ms: 300 });
    const rows = await audit.list({ q: 'exercise-a' });
    expect(rows.total).toBe(1);
    expect(rows.items[0]).toMatchObject({ source_id: 'request-a', quota_before: 15, quota_deducted: 1, quota_remaining: 14, execution: { model: 'actual-model', input_tokens: 120, output_tokens: 30, status: 'SUCCESS' } });
    expect((await logs.findById(b.accessLogId)).execution).toBeUndefined();
    expect((await quotas.findOne({ user_id: 'learner' })).evaluation_used_monthly).toBe(2);
  });
  it('denied quota creates evidence with zero deduction and no model execution', async () => {
    await learner({ evaluation_used_monthly: 15 });
    await expect(quota.checkAndDeductQuota('learner', 'EVALUATION')).rejects.toThrow();
    expect(await logs.findOne().lean()).toMatchObject({ access_granted: false, quota_deducted: 0, quota_used: 0, denial_reason: 'QUOTA_EXCEEDED' });
    expect((await audit.list({ status: 'DENIED' })).summary).toMatchObject({ total: 1, denied: 1, quota_deducted: 0 });
  });
  it('concurrent exercises reserve the final quota slot once and log the rejected request as zero', async () => {
    await learner({ evaluation_used_monthly: 14 });
    const attempts = await Promise.allSettled([
      quota.checkAndDeductQuota('learner', 'EVALUATION', 0, 'PRACTICE', 'parallel-a'),
      quota.checkAndDeductQuota('learner', 'EVALUATION', 0, 'PRACTICE', 'parallel-b'),
    ]);
    expect(attempts.filter(item => item.status === 'fulfilled')).toHaveLength(1);
    expect((await quotas.findOne({ user_id: 'learner' })).evaluation_used_monthly).toBe(15);
    expect((await audit.list({})).summary).toMatchObject({ total: 2, quota_deducted: 1, denied: 1 });
  });
  it('daily chat reservations reset the previous date without losing simultaneous increments', async () => {
    await learner({ chat_used_today: 5, chat_used_monthly: 5, last_chat_date: new Date('2020-01-01T00:00:00Z') });
    await Promise.all([quota.checkAndDeductQuota('learner', 'CHAT'), quota.checkAndDeductQuota('learner', 'CHAT')]);
    expect((await quotas.findOne({ user_id: 'learner' })).chat_used_today).toBe(2);
    expect((await audit.list({})).summary).toMatchObject({ total: 2, quota_deducted: 2 });
  });
  it('unlimited access and cache are separate from quota deduction and model usage', async () => {
    await learner({ is_premium: true });
    const result = await quota.checkAndDeductQuota('learner', 'EVALUATION');
    await quota.recordExecution(result.accessLogId, { success: true, model: 'cached-source', input_tokens: 0, output_tokens: 0, cost_usd: 0 }, { cache_hit: true });
    expect(await logs.findById(result.accessLogId).lean()).toMatchObject({ quota_deducted: 0, quota_unlimited: true, execution: { cache_hit: true, input_tokens: 0 } });
  });
  it('suspended users are logged as denied without consuming quota', async () => {
    await learner({ is_suspended: true });
    await expect(quota.checkAndDeductQuota('learner', 'CHAT')).rejects.toThrow();
    expect(await logs.findOne().lean()).toMatchObject({ access_granted: false, quota_deducted: 0, denial_reason: 'SUSPENDED' });
  });
  it('date range uses UTC+7 boundaries, stable newest-first pagination and retains unknown legacy quota', async () => {
    const base = { user_id: 'u', is_premium: false, plan_type: 'FREE', feature_type: 'EVALUATION', feature_name: 'AI_EVALUATION', access_granted: true };
    await logs.create([
      { ...base, source_id: 'outside', created_at: new Date('2026-11-12T16:59:59.999Z') },
      { ...base, source_id: 'legacy', quota_used: 1, created_at: new Date('2026-11-12T17:00:00Z') },
      { ...base, source_id: 'new', audit_version: 1, quota_deducted: 1, created_at: new Date('2026-11-13T16:59:59.999Z'), execution: { status: 'FAILED' } },
      { ...base, source_id: 'outside-end', created_at: new Date('2026-11-13T17:00:00Z') },
    ]);
    const query = { from: '2026-11-13T00:00:00+07:00', to: '2026-11-13T23:59:59.999+07:00', page_size: '1' };
    const first = await audit.list(query), second = await audit.list({ ...query, page: '2' });
    expect(first.summary).toMatchObject({ total: 2, quota_deducted: 1, unknown_quota: 1 });
    expect(first.items[0].source_id).toBe('new');
    expect(second.items[0].source_id).toBe('legacy');
    expect(second.items[0].quota_deducted).toBeUndefined();
  });
  it('search treats regex characters literally and excludes raw prompt/response content', async () => {
    await learner();
    const result = await quota.checkAndDeductQuota('learner', 'EVALUATION', 0, 'PRACTICE', 'literal.*');
    expect((await audit.list({ q: '.*' })).total).toBe(1);
    expect((await audit.list({ q: '^' })).total).toBe(0);
    await logs.collection.updateOne({ _id: (await logs.findById(result.accessLogId))._id }, { $set: { request_prompt: 'private', response_text: 'private' } });
    const item = (await audit.list({})).items[0];
    expect(item.request_prompt).toBeUndefined();
    expect(item.response_text).toBeUndefined();
  });
  it('rejects invalid pagination, timezone-free dates and reversed ranges', () => {
    for (const query of [{ page: '0' }, { page_size: '101' }, { from: '2026-11-13' }, { from: '2026-02-31T00:00:00Z' }, { status: '$ne' },
      { from: '2026-11-14T00:00:00Z', to: '2026-11-13T00:00:00Z' }]) expect(() => aiAuditQuery(query)).toThrow();
  });
  it('records a Writing execution retry separately without changing quota counters', async () => {
    await learner({ evaluation_used_monthly: 4 });
    const before = await quotas.findOne({ user_id: 'learner' }).lean();
    const id = await quota.recordEvaluationRetry('learner', 'PRACTICE', 'same-request', { evaluation_type: 'WRITING' });
    const after = await quotas.findOne({ user_id: 'learner' }).lean();
    expect(after.evaluation_used_monthly).toBe(before.evaluation_used_monthly);
    expect(await logs.findById(id).lean()).toMatchObject({ quota_deducted: 0, quota_used: 0, quota_before: 11, quota_remaining: 11, feature_name: 'AI_EVALUATION_RETRY' });
  });

});
