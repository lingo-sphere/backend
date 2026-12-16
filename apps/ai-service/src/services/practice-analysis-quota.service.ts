import {
  ConflictException,
  ForbiddenException,
  Injectable,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { createHash, randomUUID } from 'crypto';
import { DiscoveryClientService } from '@libs/config/src';
import { AiUserQuota } from '../schemas/ai-user-quota.schema';
import { AiQuotaService } from './ai-quota.service';

export const PRACTICE_ANALYSIS_LIMITS = { FREE: 3, PREMIUM: 20 };
const dayKey = (date = new Date()) =>
  new Date(date.getTime() + 7 * 3600000).toISOString().slice(0, 10);

@Injectable()
export class PracticeAnalysisQuotaService implements OnModuleInit {
  private readonly entitlementCache = new Map<
    string,
    { premium: boolean; expires: number; cacheUntil: number }
  >();
  constructor(
    @InjectModel(AiUserQuota.name) private readonly quotas: Model<any>,
    private readonly discovery: DiscoveryClientService,
    private readonly aiQuotaService: AiQuotaService,
  ) {}
  private get db() {
    return this.quotas.db;
  }
  private get daily() {
    return this.db.collection<any>('practice_analysis_daily_quotas');
  }
  private get requests() {
    return this.db.collection<any>('practice_analysis_requests');
  }
  async onModuleInit() {
    await this.requests.createIndex({
      user_id: 1,
      day: 1,
      status: 1,
      lease_until: 1,
    });
    await this.requests.createIndex(
      { expires_at: 1 },
      { expireAfterSeconds: 0 },
    );
    await this.daily.createIndex({ expires_at: 1 }, { expireAfterSeconds: 0 });
  }

  private async entitlement(userId: string, fresh = false) {
    const cached = this.entitlementCache.get(userId),
      now = Date.now();
    if (!fresh && cached && cached.cacheUntil > now && cached.expires > now)
      return cached.premium;
    const sub: any = await this.discovery.callService(
      'user',
      `/users/subscriptions/${encodeURIComponent(userId)}/my`,
      { timeout: 3000 },
    );
    if (
      !sub ||
      ![
        'FREE',
        'ACTIVE',
        'EXPIRED',
        'CANCELLED',
        'CANCELED',
        'SUSPENDED',
      ].includes(sub.status)
    ) {
      throw new ServiceUnavailableException(
        'Không xác minh được gói tài khoản; chưa trừ lượt phân tích',
      );
    }
    const expires = sub.expires_at
      ? new Date(sub.expires_at).getTime()
      : Infinity;
    const plan = sub.plan_id && typeof sub.plan_id === 'object' ? sub.plan_id : sub.plan;
    const explicitlyFree = sub.plan_slug === 'free' || sub.plan_type === 'FREE' || plan?.slug === 'free' || plan?.plan_type === 'FREE';
    const premium = !explicitlyFree &&
      sub.status === 'ACTIVE' &&
      sub.is_premium === true &&
      Number.isFinite(expires) &&
      expires > now;
    // Lifetime subscriptions in this system also carry a concrete expiry date.
    if (this.entitlementCache.size >= 1000)
      this.entitlementCache.delete(this.entitlementCache.keys().next().value);
    this.entitlementCache.set(userId, {
      premium,
      expires: premium ? expires : Infinity,
      cacheUntil: now + 60000,
    });
    return premium;
  }

  private async transaction<T>(work: (session: any) => Promise<T>): Promise<T> {
    for (let attempt = 0; attempt < 3; attempt++) {
      const session = await this.db.startSession();
      try {
        let value: T;
        await session.withTransaction(async () => {
          value = await work(session);
        });
        return value;
      } catch (error) {
        if (error.code !== 11000 || attempt === 2) throw error;
      } finally {
        await session.endSession();
      }
    }
  }

  private async releaseExpired(userId: string, day: string) {
    const rows = await this.requests
      .find({
        user_id: userId,
        day,
        status: 'RESERVED',
        lease_until: { $lte: new Date() },
      })
      .limit(30)
      .toArray();
    for (const row of rows)
      await this.transaction(async (session) => {
        const expired = await this.requests.updateOne(
          {
            _id: row._id,
            status: 'RESERVED',
            owner: row.owner,
            lease_until: { $lte: new Date() },
          },
          { $set: { status: 'EXPIRED' } },
          { session },
        );
        if (expired.modifiedCount)
          await this.daily.updateOne(
            { _id: `${userId}:${row.day}`, reserved: { $gt: 0 } },
            { $inc: { reserved: -1 } },
            { session },
          );
      });
  }

  async status(userId: string, fresh = false) {
    const [premium, userQuota, freeLimits] = await Promise.all([
      this.entitlement(userId, fresh),
      this.quotas.findOne({ user_id: userId }).select('diagnosis_quota_daily').lean(),
      this.aiQuotaService.getFreeTierLimits(),
    ]);
    const day = dayKey();
    await this.releaseExpired(userId, day);
    const row = await this.daily.findOne({ _id: `${userId}:${day}` });
    const customLimit = Number((userQuota as any)?.diagnosis_quota_daily);
    const limit = Number.isInteger(customLimit) && customLimit >= 1 && customLimit <= 500
      ? customLimit
      : premium
        ? PRACTICE_ANALYSIS_LIMITS.PREMIUM
        : freeLimits.diagnosis_quota_daily || PRACTICE_ANALYSIS_LIMITS.FREE;
    return {
      day,
      timezone: 'Asia/Ho_Chi_Minh',
      plan: premium ? 'PREMIUM' : 'FREE',
      limit,
      used: row?.used || 0,
      reserved: row?.reserved || 0,
      remaining: Math.max(0, limit - (row?.used || 0) - (row?.reserved || 0)),
      resets_at: new Date(
        new Date(`${day}T00:00:00+07:00`).getTime() + 86400000,
      ).toISOString(),
      source: 'SERVER_SUBSCRIPTION',
      retry_attempts_remaining: Math.max(0, limit * 3 - (row?.attempted || 0)),
    };
  }

  async analyze<T>(
    userId: string,
    requestId: string,
    payload: unknown,
    generate: () => Promise<T>,
  ): Promise<T & { quota: any }> {
    const id = createHash('sha256')
      .update(`${userId}:${requestId}`)
      .digest('hex');
    const hash = createHash('sha256')
      .update(JSON.stringify(payload))
      .digest('hex');
    const existing = await this.requests.findOne({ _id: id });
    if (existing && existing.payload_hash !== hash)
      throw new ConflictException('Mã phân tích không khớp dữ liệu');
    if (existing?.status === 'COMPLETED')
      return { ...existing.result, quota: await this.status(userId) };
    if (
      existing?.status === 'RESERVED' &&
      new Date(existing.lease_until).getTime() <= Date.now()
    ) {
      await this.releaseExpired(userId, existing.day);
    }
    const quota = await this.status(userId, true),
      owner = randomUUID();
    const reservation: any = await this.transaction(async (session) => {
      const current = await this.requests.findOne({ _id: id }, { session });
      if (current?.payload_hash && current.payload_hash !== hash)
        throw new ConflictException('Mã phân tích không khớp dữ liệu');
      if (current?.status === 'COMPLETED') return { cached: current.result };
      if (current?.status === 'RESERVED')
        throw new ConflictException('Phân tích này đang được xử lý');
      const dailyId = `${userId}:${quota.day}`;
      await this.daily.updateOne(
        { _id: dailyId },
        {
          $setOnInsert: {
            user_id: userId,
            day: quota.day,
            used: 0,
            reserved: 0,
            attempted: 0,
            expires_at: new Date(Date.now() + 40 * 86400000),
          },
        },
        { upsert: true, session },
      );
      const slot = await this.daily.updateOne(
        {
          _id: dailyId,
          $expr: {
            $and: [
              { $lt: [{ $add: ['$used', '$reserved'] }, quota.limit] },
              { $lt: ['$attempted', quota.limit * 3] },
            ],
          },
        },
        { $inc: { reserved: 1, attempted: 1 } },
        { session },
      );
      if (!slot.modifiedCount) {
        const actual = await this.daily.findOne({ _id: dailyId }, { session });
        const remaining = Math.max(
          0,
          quota.limit - actual.used - actual.reserved,
        );
        throw new ForbiddenException({
          code: remaining
            ? 'PRACTICE_ANALYSIS_RETRY_LIMIT'
            : 'PRACTICE_ANALYSIS_LIMIT',
          message: remaining
            ? 'Tạm dừng thử lại sau nhiều lần AI không thành công trong ngày'
            : 'Đã hết lượt phân tích AI trong ngày',
          quota: {
            ...quota,
            used: actual.used,
            reserved: actual.reserved,
            remaining,
            retry_attempts_remaining: Math.max(
              0,
              quota.limit * 3 - actual.attempted,
            ),
          },
        });
      }
      await this.requests.updateOne(
        { _id: id },
        {
          $set: {
            user_id: userId,
            request_id: requestId,
            payload_hash: hash,
            day: quota.day,
            status: 'RESERVED',
            owner,
            lease_until: new Date(Date.now() + 90000),
            expires_at: new Date(Date.now() + 30 * 86400000),
          },
        },
        { upsert: true, session },
      );
      return { cached: null };
    });
    if (reservation.cached)
      return { ...reservation.cached, quota: await this.status(userId) };
    try {
      const result = await generate();
      await this.transaction(async (session) => {
        const saved = await this.requests.updateOne(
          {
            _id: id,
            status: 'RESERVED',
            owner,
            lease_until: { $gt: new Date() },
          },
          {
            $set: { status: 'COMPLETED', result, completed_at: new Date() },
            $unset: { owner: '', lease_until: '' },
          },
          { session },
        );
        if (!saved.modifiedCount)
          throw new ConflictException('Phiên phân tích đã hết hạn');
        await this.daily.updateOne(
          { _id: `${userId}:${quota.day}`, reserved: { $gt: 0 } },
          { $inc: { used: 1, reserved: -1 } },
          { session },
        );
      });
      return { ...result, quota: await this.status(userId) };
    } catch (error) {
      await this.transaction(async (session) => {
        const released = await this.requests.updateOne(
          { _id: id, owner, status: 'RESERVED' },
          {
            $set: { status: 'FAILED' },
            $unset: { owner: '', lease_until: '' },
          },
          { session },
        );
        if (released.modifiedCount)
          await this.daily.updateOne(
            { _id: `${userId}:${quota.day}`, reserved: { $gt: 0 } },
            { $inc: { reserved: -1 } },
            { session },
          );
      });
      throw error;
    }
  }
}
