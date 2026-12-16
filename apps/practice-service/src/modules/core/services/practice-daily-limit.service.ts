import { BadRequestException, ForbiddenException, Injectable, OnModuleInit, Optional, ServiceUnavailableException } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection, ClientSession, Model, Types } from 'mongoose';
import { DiscoveryClientService } from '@libs/config/src';
import { RedisService } from '@libs/common/src';
import { dailyAiWindow } from '@libs/common/src/utils/ai-daily-quota.util';

export const DAILY_PRACTICE_SKILLS = ['LISTENING', 'READING', 'GRAMMAR', 'IPA'] as const;
export type DailyPracticeSkill = typeof DAILY_PRACTICE_SKILLS[number];
const labels = { LISTENING: 'Nghe', READING: 'Đọc', GRAMMAR: 'Ngữ pháp', IPA: 'IPA' };
const DEFAULT_SKILL_LIMITS: Record<DailyPracticeSkill, number> = {
  LISTENING: 5,
  READING: 5,
  GRAMMAR: 5,
  IPA: 5,
};

@Injectable()
export class PracticeDailyLimitService implements OnModuleInit {
  private readonly plans = new Map<string, { premium: boolean; until: number }>();
  private readonly skillLimitsCache = new Map<string, { limits: Record<DailyPracticeSkill, number>; until: number }>();

  constructor(
    @InjectConnection() private readonly db: Connection,
    private readonly discovery: DiscoveryClientService,
    @Optional() private readonly redis?: RedisService,
  ) {}

  private get counters() { return this.db.collection<any>('practice_daily_limits'); }
  private get ipaSessions() { return this.db.collection<any>('pronunciation_practice_sessions'); }

  async onModuleInit() {
    await Promise.all([
      this.counters.createIndex({ user_id: 1, day: 1, skill: 1 }),
      this.counters.createIndex({ expires_at: 1 }, { expireAfterSeconds: 0 }),
      this.ipaSessions.createIndex({ expires_at: 1 }, { expireAfterSeconds: 0 }),
    ]);
  }

  private validLimit(value: unknown, fallback = 5) {
    const n = Number(value);
    return Number.isInteger(n) && n >= 1 && n <= 500 ? n : fallback;
  }

  private parseLimits(raw: unknown): Record<DailyPracticeSkill, number> | null {
    if (!raw) return null;
    let obj: Record<string, unknown> | null = null;
    if (typeof raw === 'string') {
      try { obj = JSON.parse(raw) as Record<string, unknown>; } catch { return null; }
    } else if (typeof raw === 'object') {
      obj = raw as Record<string, unknown>;
    }
    if (!obj) return null;
    return {
      LISTENING: this.validLimit(obj.listening_quota_daily),
      READING: this.validLimit(obj.reading_quota_daily),
      GRAMMAR: this.validLimit(obj.grammar_quota_daily),
      IPA: this.validLimit(obj.ipa_quota_daily),
    };
  }

  private async limitsForUser(userId: string, fresh = false): Promise<Record<DailyPracticeSkill, number>> {
    const now = Date.now();
    const cached = this.skillLimitsCache.get(userId);
    if (!fresh && cached && cached.until > now) return cached.limits;

    let resolved: Record<DailyPracticeSkill, number> | null = null;
    if (!fresh && this.redis) {
      const userRedis = await this.redis.get(`user:practice_limits:${userId}`).catch(() => null);
      resolved = this.parseLimits(userRedis);
    }

    if (!resolved) {
      try {
        const remote = await this.discovery.callService<Record<string, unknown>>(
          'ai',
          `/ai/internal/user-limits/${encodeURIComponent(userId)}`,
          { timeout: 2500 },
        );
        resolved = this.parseLimits(remote);
        if (resolved && this.redis) {
          await this.redis.set(
            `user:practice_limits:${userId}`,
            {
              listening_quota_daily: resolved.LISTENING,
              reading_quota_daily: resolved.READING,
              grammar_quota_daily: resolved.GRAMMAR,
              ipa_quota_daily: resolved.IPA,
            },
            30,
          ).catch(() => null);
        }
      } catch {
        // Fallback sang cấu hình toàn sàn trong Redis hoặc mặc định 5
      }
    }

    if (!resolved && this.redis) {
      const globalRedis = await this.redis.get('config:free_practice_limits').catch(() => null);
      resolved = this.parseLimits(globalRedis);
    }

    const limits = resolved || { ...DEFAULT_SKILL_LIMITS };
    if (this.skillLimitsCache.size >= 1000) this.skillLimitsCache.delete(this.skillLimitsCache.keys().next().value);
    this.skillLimitsCache.set(userId, { limits, until: now + 5000 });
    return limits;
  }

  private async premium(userId: string, fresh = false) {
    if (!userId) throw new BadRequestException('Thiếu tài khoản học viên');
    const now = Date.now(), cached = this.plans.get(userId);
    if (!fresh && cached && cached.until > now) return cached.premium;
    const sub: any = await this.discovery.callService('user', `/users/subscriptions/${encodeURIComponent(userId)}/my`, { timeout: 3000 });
    if (!sub || !['FREE', 'ACTIVE', 'EXPIRED', 'CANCELLED', 'CANCELED', 'SUSPENDED'].includes(sub.status))
      throw new ServiceUnavailableException('Chưa xác minh được gói tài khoản. Vui lòng thử lại; chưa trừ lượt luyện tập.');
    const plan = typeof sub.plan_id === 'object' ? sub.plan_id : sub.plan;
    const free = sub.plan_slug === 'free' || sub.plan_type === 'FREE' || plan?.slug === 'free' || plan?.plan_type === 'FREE';
    const expires = new Date(sub.expires_at || 0).getTime();
    const premium = !free && sub.status === 'ACTIVE' && sub.is_premium === true && expires > now;
    if (this.plans.size >= 1000) this.plans.delete(this.plans.keys().next().value);
    const ttl = premium ? 60000 : 5000;
    this.plans.set(userId, { premium, until: Math.min(now + ttl, premium ? expires : Infinity) });
    return premium;
  }

  async status(userId: string) {
    const [premium, limits] = await Promise.all([
      this.premium(userId),
      this.limitsForUser(userId),
    ]);
    const window = dailyAiWindow();
    const rows = await this.counters.find({ user_id: userId, day: window.day }).toArray();
    return { period: 'DAY', timezone: 'Asia/Ho_Chi_Minh', resets_at: window.resets_at, is_premium: premium,
      skills: Object.fromEntries(DAILY_PRACTICE_SKILLS.map(skill => {
        const used = Number(rows.find(row => row.skill === skill)?.used || 0);
        const skillLimit = limits[skill];
        return [skill, { used, limit: premium ? null : skillLimit, remaining: premium ? null : Math.max(0, skillLimit - used), is_unlimited: premium }];
      })) };
  }

  async resetUser(userId: string) {
    const window = dailyAiWindow();
    const result = await this.counters.updateMany(
      { user_id: userId, day: window.day },
      { $set: { used: 0 } },
    );
    this.skillLimitsCache.delete(userId);
    return { success: true, user_id: userId, day: window.day, modified_count: result.modifiedCount };
  }

  async resetAll() {
    const window = dailyAiWindow();
    const result = await this.counters.updateMany(
      { day: window.day },
      { $set: { used: 0 } },
    );
    this.skillLimitsCache.clear();
    return { success: true, day: window.day, modified_count: result.modifiedCount };
  }

  /** Counter and newly created attempt commit together, including concurrent requests. */
  async withAttempt<T>(userId: string, skill: DailyPracticeSkill, work: (session: ClientSession) => Promise<T>): Promise<T> {
    let [premium, limits] = await Promise.all([
      this.premium(userId),
      this.limitsForUser(userId),
    ]);
    let skillLimit = limits[skill];
    const window = dailyAiWindow();
    const id = `${userId}:${window.day}:${skill}`;
    // Initialize outside the transaction to avoid duplicate upsert races on first use.
    try { await this.counters.updateOne({ _id: id }, { $setOnInsert: { user_id: userId, day: window.day, skill, used: 0, expires_at: new Date(Date.now() + 40 * 86400000) } }, { upsert: true }); }
    catch (error) { if (error.code !== 11000) throw error; }
    const session = await this.db.startSession();
    try {
      let result: T;
      await session.withTransaction(async () => {
        let reserved = await this.counters.updateOne({ _id: id, ...(premium ? {} : { used: { $lt: skillLimit } }) }, { $inc: { used: 1 } }, { session });
        if (!reserved.modifiedCount && !premium) {
          const [freshPremium, freshLimits] = await Promise.all([
            this.premium(userId, true),
            this.limitsForUser(userId, true),
          ]);
          premium = freshPremium;
          skillLimit = freshLimits[skill];
          if (premium) {
            reserved = await this.counters.updateOne({ _id: id }, { $inc: { used: 1 } }, { session });
          } else {
            reserved = await this.counters.updateOne({ _id: id, used: { $lt: skillLimit } }, { $inc: { used: 1 } }, { session });
          }
        }
        if (!reserved.modifiedCount) throw new ForbiddenException({ error_code: 'PRACTICE_DAILY_LIMIT_EXCEEDED', skill, period: 'DAY', limit: skillLimit, remaining: 0, resets_at: window.resets_at,
          message: `Bạn đã dùng hết ${skillLimit} lượt luyện ${labels[skill]} hôm nay. Vui lòng quay lại sau 0h (giờ Việt Nam).` });
        result = await work(session);
      });
      return result!;
    } finally { await session.endSession(); }
  }

  async create<T>(userId: string, skill: DailyPracticeSkill, model: Model<T>, data: any) {
    return this.withAttempt(userId, skill, async session => (await model.create([data], { session }))[0]);
  }

  async startIpa(userId: string, exercises: any[]) {
    if (!exercises.length) return exercises;
    const id = new Types.ObjectId();
    await this.withAttempt(userId, 'IPA', session => this.ipaSessions.insertOne({ _id: id, user_id: userId,
      exercise_ids: exercises.map(item => String(item._id)), submitted_ids: [], created_at: new Date(),
      expires_at: new Date(Date.now() + 7 * 86400000) }, { session }));
    return exercises.map(item => ({ ...item, practice_session_id: String(id) }));
  }

  async submitIpa<T>(userId: string, model: Model<T>, data: any) {
    // Older clients submit stand-alone exercises; each is one attempt.
    if (!data.session_id) return this.create(userId, 'IPA', model, data);
    if (!Types.ObjectId.isValid(data.session_id)) throw new BadRequestException('Phiên IPA không hợp lệ. Hãy mở lại bài luyện.');
    const session = await this.db.startSession();
    try {
      let result: any;
      await session.withTransaction(async () => {
        const row = await this.ipaSessions.findOne({ _id: new Types.ObjectId(data.session_id), user_id: userId,
          exercise_ids: data.exercise_id, expires_at: { $gt: new Date() } }, { session });
        if (!row) throw new BadRequestException('Phiên IPA đã hết hạn hoặc không chứa bài này. Hãy mở lại bài luyện.');
        if (row.submitted_ids.includes(data.exercise_id)) {
          const saved: any = await model.findOne({ user_id: userId, session_id: data.session_id, exercise_id: data.exercise_id } as any).session(session);
          if (!saved || saved.user_selected_option !== data.user_selected_option || saved.user_guess !== data.user_guess)
            throw new BadRequestException('Câu hỏi này đã được nộp với đáp án khác trong phiên IPA.');
          saved.$locals.quotaReplay = true;
          result = saved;
          return;
        }
        await this.ipaSessions.updateOne({ _id: row._id }, { $addToSet: { submitted_ids: data.exercise_id } }, { session });
        result = (await model.create([data], { session }))[0];
      });
      return result;
    } finally { await session.endSession(); }
  }
}
