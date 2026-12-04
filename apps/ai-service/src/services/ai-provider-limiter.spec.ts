import { MongoMemoryServer } from 'mongodb-memory-server';
import { createConnection, Connection } from 'mongoose';
import { AiProviderLimiterService } from './ai-provider-limiter.service';
import { runWithAiWorkload } from '@libs/common/src/utils/ai-workload.util';
import { budgetSignal } from '@libs/common/src/utils/request-budget.util';

describe('shared provider admission', () => {
  let mongo: MongoMemoryServer, db: Connection;
  const make = (overrides: Record<string, unknown> = {}) =>
    new AiProviderLimiterService(db, {
      get: (key: string) =>
        ({
          AI_GEMINI_MAX_CONCURRENT: 1,
          AI_GEMINI_REQUESTS_PER_MINUTE: 2,
          AI_GEMINI_INPUT_TOKENS_PER_MINUTE: 20,
          ...overrides,
        })[key],
    } as any);
  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    db = await createConnection(mongo.getUri()).asPromise();
  });
  afterAll(async () => {
    await db.close();
    await mongo.stop();
  });
  beforeEach(async () => {
    await db.db.collection('ai_provider_admission').deleteMany({});
  });
  it('shares concurrency across instances, then releases only the owning permit', async () => {
    const budget = budgetSignal(3000);
    try {
      const one = await make().acquire('gemini', 'model', 5, budget.signal);
      let finished = false;
      const pending = make()
        .acquire('gemini', 'model', 5, budget.signal)
        .then((result) => {
          finished = true;
          return result;
        });
      await new Promise((resolve) => setTimeout(resolve, 60));
      expect(finished).toBe(false);
      await one.release();
      const two = await pending;
      expect(two.waitMs).toBeGreaterThan(0);
      await one.release();
      expect(
        (await db.db.collection('ai_provider_admission').findOne({})).active,
      ).toHaveLength(1);
      await two.release();
    } finally {
      budget.dispose();
    }
  });
  it.each([
    { rpm: 1, tokens: 1 },
    { rpm: 10, tokens: 15 },
  ])(
    'enforces sliding RPM/estimated-input TPM $rpm/$tokens',
    async ({ rpm, tokens }) => {
      const limiter = make({ AI_GEMINI_REQUESTS_PER_MINUTE: rpm });
      const firstBudget = budgetSignal(1000),
        secondBudget = budgetSignal(150);
      try {
        const first = await limiter.acquire(
          'gemini',
          'limited',
          tokens,
          firstBudget.signal,
        );
        await first.release();
        await expect(
          limiter.acquire('gemini', 'limited', tokens, secondBudget.signal),
        ).rejects.toThrow('REQUEST_BUDGET_EXHAUSTED');
      } finally {
        firstBudget.dispose();
        secondBudget.dispose();
      }
    },
  );
  it('honors shared cooldown instead of bypassing it when all keys are busy', async () => {
    const a = make(),
      b = make();
    const firstBudget = budgetSignal(1000),
      waiting = budgetSignal(150);
    try {
      await (
        await a.acquire('gemini', 'cooldown', 1, firstBudget.signal)
      ).release();
      await a.cooldown('gemini', 'cooldown', 2000);
      await expect(
        b.acquire('gemini', 'cooldown', 1, waiting.signal),
      ).rejects.toThrow('REQUEST_BUDGET_EXHAUSTED');
    } finally {
      firstBudget.dispose();
      waiting.dispose();
    }
  });
  it('recovers expired worker permits without deleting a new owner', async () => {
    const budget = budgetSignal(2000);
    try {
      const old = await make().acquire('gemini', 'recovery', 1, budget.signal);
      await db.db
        .collection('ai_provider_admission')
        .updateOne({}, { $set: { 'active.0.until': Date.now() - 1 } });
      const next = await make().acquire('gemini', 'recovery', 1, budget.signal);
      await old.release();
      expect(
        (await db.db.collection('ai_provider_admission').findOne({})).active,
      ).toHaveLength(1);
      await next.release();
    } finally {
      budget.dispose();
    }
  });
  it('bounds the shared waiting queue and removes cancelled tickets', async () => {
    const limiter = make({
      AI_GEMINI_MAX_WAITING: 1,
      AI_GEMINI_REQUESTS_PER_MINUTE: 10,
    });
    const budget = budgetSignal(3000),
      waiter = new AbortController();
    try {
      const active = await limiter.acquire(
        'gemini',
        'bounded',
        1,
        budget.signal,
      );
      const waiting = limiter
        .acquire('gemini', 'bounded', 1, waiter.signal)
        .catch((error) => error);
      await new Promise((resolve) => setTimeout(resolve, 80));
      await expect(
        limiter.acquire('gemini', 'bounded', 1, budget.signal),
      ).rejects.toThrow('AI_PROVIDER_QUEUE_FULL');
      waiter.abort();
      expect((await waiting).message).toBe('REQUEST_BUDGET_EXHAUSTED');
      expect(
        (await db.db.collection('ai_provider_admission').findOne({})).waiting,
      ).toHaveLength(0);
      await active.release();
    } finally {
      budget.dispose();
      waiter.abort();
    }
  });
  it('keeps light concurrency independent when the grading limit is lowered', async () => {
    const limiter = make({ AI_GEMINI_MAX_CONCURRENT: 4, AI_GRADING_MAX_CONCURRENT: 1, AI_LIGHT_MAX_CONCURRENT: 3, AI_GEMINI_REQUESTS_PER_MINUTE: 100, AI_GEMINI_INPUT_TOKENS_PER_MINUTE: 0 });
    const budget = budgetSignal(3000), cancel = new AbortController();
    const permits: any[] = [];
    const first = await runWithAiWorkload('GRADING', () => limiter.acquire('gemini', 'separate', 1, budget.signal)); permits.push(first);
    const blocked = runWithAiWorkload('GRADING', () => limiter.acquire('gemini', 'separate', 1, cancel.signal)).catch(e => e);
    try {
      for (let i = 0; i < 3; i++) permits.push(await limiter.acquire('gemini', 'separate', 1, budget.signal));
      const row = await db.db.collection('ai_provider_admission').findOne({});
      expect(row.active.filter((p: any) => p.workload === 'LIGHT')).toHaveLength(3);
      expect(row.active.filter((p: any) => p.workload === 'GRADING')).toHaveLength(1);
    } finally { cancel.abort(); await blocked; await Promise.all(permits.map(p => p.release())); budget.dispose(); }
  });
  it('keeps RPM shared instead of doubling provider quota across groups', async () => {
    const limiter = make({ AI_GEMINI_MAX_CONCURRENT: 4, AI_GEMINI_REQUESTS_PER_MINUTE: 1 });
    const budget = budgetSignal(1000), waiting = budgetSignal(150);
    try {
      const heavy = await runWithAiWorkload('GRADING', () => limiter.acquire('gemini', 'shared-rate', 1, budget.signal));
      await heavy.release();
      await expect(limiter.acquire('gemini', 'shared-rate', 1, waiting.signal)).rejects.toThrow('REQUEST_BUDGET_EXHAUSTED');
    } finally { budget.dispose(); waiting.dispose(); }
  });
  it('admits a light ticket even when the grading queue is full and gives it the next slot', async () => {
    const limiter = make({ AI_GEMINI_MAX_CONCURRENT: 1, AI_GEMINI_MAX_WAITING: 1, AI_GEMINI_REQUESTS_PER_MINUTE: 100, AI_GEMINI_INPUT_TOKENS_PER_MINUTE: 0 });
    const budget = budgetSignal(4000), cancel = new AbortController();
    const heavy = await runWithAiWorkload('GRADING', () => limiter.acquire('gemini', 'priority', 1, budget.signal));
    let heavyFinished = false;
    const nextHeavy = runWithAiWorkload('GRADING', () => limiter.acquire('gemini', 'priority', 1, cancel.signal)).then(p => { heavyFinished = true; return p; }).catch(e => e);
    await new Promise(r => setTimeout(r, 50));
    const light = limiter.acquire('gemini', 'priority', 1, budget.signal);
    try {
      await new Promise(r => setTimeout(r, 50)); await heavy.release();
      const permit = await light;
      expect(heavyFinished).toBe(false);
      await permit.release();
      const heavyPermit = await nextHeavy; expect(heavyPermit.release).toBeInstanceOf(Function); await heavyPermit.release();
    } finally { cancel.abort(); await nextHeavy; await heavy.release(); budget.dispose(); }
  });

});
