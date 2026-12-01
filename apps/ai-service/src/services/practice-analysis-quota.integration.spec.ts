import { createConnection, Connection } from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { PracticeAnalysisQuotaService } from './practice-analysis-quota.service';
import { createHash } from 'crypto';

describe('practice analysis entitlement and quota', () => {
  let mongo: MongoMemoryReplSet,
    db: Connection,
    service: PracticeAnalysisQuotaService,
    discovery: any;
  beforeAll(async () => {
    mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    db = await createConnection(mongo.getUri()).asPromise();
  }, 60000);
  afterAll(async () => {
    await db?.close();
    await mongo?.stop();
  });
  beforeEach(async () => {
    for (const c of await db.db.listCollections().toArray())
      await db.collection(c.name).deleteMany({});
    discovery = {
      callService: jest.fn(async () => ({ status: 'FREE', is_premium: false })),
    };
    service = new PracticeAnalysisQuotaService({ db } as any, discovery);
  });
  const premium = () =>
    discovery.callService.mockResolvedValue({
      status: 'ACTIVE',
      is_premium: true,
      expires_at: new Date(Date.now() + 86400000).toISOString(),
    });
  it('limits Free to three and every VIP plan to ten; polling consumes nothing', async () => {
    expect(await service.status('free')).toMatchObject({
      plan: 'FREE',
      limit: 3,
      used: 0,
      remaining: 3,
    });
    expect(await service.status('free')).toMatchObject({
      used: 0,
      remaining: 3,
    });
    premium();
    for (const plan of [
      'vip-1-month',
      'vip-3-month',
      'vip-1-year',
      'vip-lifetime',
    ])
      expect(await service.status(plan)).toMatchObject({
        plan: 'PREMIUM',
        limit: 10,
        used: 0,
        remaining: 10,
      });
    expect(
      await db.collection('practice_analysis_daily_quotas').countDocuments(),
    ).toBe(0);
  });
  it('never exceeds the Free quota with simultaneous requests', async () => {
    const generate = jest.fn(async () => ({ headline: 'result' }));
    const outputs = await Promise.allSettled(
      Array.from({ length: 9 }, (_, i) =>
        service.analyze('free', `request-${i}`, { id: i }, generate),
      ),
    );
    expect(outputs.filter((o) => o.status === 'fulfilled')).toHaveLength(3);
    expect(generate).toHaveBeenCalledTimes(3);
    expect(await service.status('free')).toMatchObject({
      limit: 3,
      used: 3,
      reserved: 0,
      remaining: 0,
    });
  });
  it('counts duplicate successful request IDs only once', async () => {
    const generate = jest.fn(async () => ({ headline: 'same result' }));
    const first = await service.analyze('free', 'same', { id: 1 }, generate);
    const second = await service.analyze('free', 'same', { id: 1 }, generate);
    expect(first.headline).toBe(second.headline);
    expect(generate).toHaveBeenCalledTimes(1);
    expect(await service.status('free')).toMatchObject({
      used: 1,
      remaining: 2,
    });
    await expect(
      service.analyze('free', 'same', { id: 2 }, generate),
    ).rejects.toThrow('không khớp');
  });
  it('does not double-generate concurrent copies of a request', async () => {
    const generate = jest.fn(async () => ({ headline: 'result' }));
    await Promise.allSettled(
      Array.from({ length: 5 }, () =>
        service.analyze('free', 'same', { id: 1 }, generate),
      ),
    );
    expect(generate).toHaveBeenCalledTimes(1);
    expect(await service.status('free')).toMatchObject({
      used: 1,
      reserved: 0,
    });
  });
  it('releases failed reservations and charges a successful retry once', async () => {
    await expect(
      service.analyze('free', 'retry', { id: 1 }, async () => {
        throw new Error('provider failed');
      }),
    ).rejects.toThrow('provider failed');
    expect(await service.status('free')).toMatchObject({
      used: 0,
      reserved: 0,
      remaining: 3,
    });
    await service.analyze('free', 'retry', { id: 1 }, async () => ({
      headline: 'success',
    }));
    expect(await service.status('free')).toMatchObject({
      used: 1,
      reserved: 0,
      remaining: 2,
    });
  });
  it('reclaims a crashed worker reservation without charging a success', async () => {
    const q = await service.status('free');
    await db
      .collection('practice_analysis_daily_quotas')
      .insertOne({
        _id: `free:${q.day}` as any,
        user_id: 'free',
        day: q.day,
        used: 0,
        reserved: 1,
        attempted: 1,
      });
    await db
      .collection('practice_analysis_requests')
      .insertOne({
        _id: createHash('sha256').update('free:crashed').digest('hex') as any,
        user_id: 'free',
        day: q.day,
        status: 'RESERVED',
        owner: 'dead',
        lease_until: new Date(0),
      });
    expect(await service.status('free')).toMatchObject({
      used: 0,
      reserved: 0,
      remaining: 3,
    });
  });
  it('does not carry yesterday usage into today and resets at Vietnam midnight', async () => {
    const q = await service.status('free');
    await db
      .collection('practice_analysis_daily_quotas')
      .insertOne({
        _id: 'free:2000-01-01' as any,
        user_id: 'free',
        day: '2000-01-01',
        used: 3,
        reserved: 0,
      });
    expect(await service.status('free')).toMatchObject({
      used: 0,
      remaining: 3,
      timezone: 'Asia/Ho_Chi_Minh',
    });
    expect(new Date(q.resets_at).getUTCHours()).toBe(17);
  });
  it('does not trust expired premium status or a client plan claim', async () => {
    discovery.callService.mockResolvedValue({
      status: 'ACTIVE',
      is_premium: true,
      expires_at: new Date(0).toISOString(),
    });
    expect(await service.status('expired')).toMatchObject({
      plan: 'FREE',
      limit: 3,
    });
    await service.analyze(
      'expired',
      'claim',
      { plan: 'PREMIUM' },
      async () => ({ headline: 'result' }),
    );
    expect(await service.status('expired')).toMatchObject({
      limit: 3,
      used: 1,
    });
  });
  it('fails without reserving quota if entitlement cannot be verified', async () => {
    discovery.callService.mockResolvedValue(null);
    await expect(
      service.analyze('unknown', 'r', {}, async () => ({ headline: 'result' })),
    ).rejects.toThrow('Không xác minh');
    expect(
      await db.collection('practice_analysis_daily_quotas').countDocuments(),
    ).toBe(0);
  });
  it('does not interpret an active Free subscription as VIP', async () => {
    discovery.callService.mockResolvedValue({status:'ACTIVE',is_premium:true,expires_at:new Date(Date.now()+86400000).toISOString(),plan_id:{slug:'free',plan_type:'FREE'}});
    expect(await service.status('active-free')).toMatchObject({plan:'FREE',limit:3});
  });
  it('can retry an expired reservation created before a daily reset', async () => {
    const id = createHash('sha256').update('free:old').digest('hex');
    await db
      .collection('practice_analysis_daily_quotas')
      .insertOne({
        _id: 'free:2000-01-01' as any,
        user_id: 'free',
        day: '2000-01-01',
        used: 0,
        reserved: 1,
        attempted: 1,
      });
    await db.collection('practice_analysis_requests').insertOne({
      _id: id as any,
      user_id: 'free',
      day: '2000-01-01',
      status: 'RESERVED',
      owner: 'dead',
      lease_until: new Date(0),
      payload_hash: createHash('sha256')
        .update(JSON.stringify({ id: 1 }))
        .digest('hex'),
    });
    await service.analyze('free', 'old', { id: 1 }, async () => ({
      headline: 'recovered',
    }));
    expect(await service.status('free')).toMatchObject({
      used: 1,
      reserved: 0,
    });
    expect(
      (
        await db
          .collection('practice_analysis_daily_quotas')
          .findOne({ _id: 'free:2000-01-01' as any })
      ).reserved,
    ).toBe(0);
  });
  it('caps unsuccessful provider attempts separately from successful daily quota', async () => {
    const generate = jest.fn(async () => {
      throw new Error('provider unavailable');
    });
    for (let i = 0; i < 9; i++)
      await expect(
        service.analyze('free', 'retry-cap', {}, generate),
      ).rejects.toThrow();
    await expect(
      service.analyze('free', 'retry-cap', {}, generate),
    ).rejects.toMatchObject({
      response: { code: 'PRACTICE_ANALYSIS_RETRY_LIMIT' },
    });
    expect(generate).toHaveBeenCalledTimes(9);
    expect(await service.status('free')).toMatchObject({
      used: 0,
      remaining: 3,
      retry_attempts_remaining: 0,
    });
  });
});
