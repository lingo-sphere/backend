// Service quản lý hạn mức và định mức sử dụng AI cho học viên và hệ thống.
import { BadRequestException, ForbiddenException, Injectable, Logger, Optional } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { RedisService } from '@libs/common/src/redis/redis.service';
import { DiscoveryClientService } from '@libs/config/src';
import {
  AiPremiumAccessLog,
  AiPremiumAccessLogDocument,
  AiQuotaAlert,
  AiQuotaAlertDocument,
  AiUserQuota,
  AiUserQuotaDocument,
} from '@apps/ai-service/src/schemas/ai-user-quota.schema';
import { AiSetting, AiSettingDocument } from '@apps/ai-service/src/schemas/ai-setting.schema';
import {
  DAILY_AI_BUCKETS,
  DAILY_AI_DEFAULT_LIMIT,
  DAILY_DIAGNOSIS_DEFAULT_FREE_LIMIT,
  DAILY_DIAGNOSIS_DEFAULT_PREMIUM_LIMIT,
  DailyAiBucket,
  dailyAiBucket,
  dailyAiLimitKey,
  dailyAiUsed,
  dailyAiWindow,
  dailyAiReservation,
} from '@libs/common/src/utils/ai-daily-quota.util';
import { nextMonthlyAiResetIso } from '@libs/common/src/utils/ai-quota-reset.util';

export type AiFeatureType = 'EVALUATION' | 'TRANSLATION' | 'CHAT' | 'TUTOR' | 'RAG';

const DAILY_LIMIT_FIELDS = [
  'chat_quota_daily',
  'translation_quota_daily',
  'speaking_quota_daily',
  'writing_quota_daily',
  'listening_quota_daily',
  'reading_quota_daily',
  'grammar_quota_daily',
  'ipa_quota_daily',
] as const;

export interface FreeTierAiLimits {
  chat_quota_daily: number;
  translation_quota_daily: number;
  speaking_quota_daily: number;
  writing_quota_daily: number;
  listening_quota_daily: number;
  reading_quota_daily: number;
  grammar_quota_daily: number;
  ipa_quota_daily: number;
  diagnosis_quota_daily: number;
  chat_messages_limit: number;
  context_token_limit: number;
  translation_quota_monthly: number;
  evaluation_quota_monthly: number;
  free_owned_decks_limit: number;
  free_saved_decks_limit: number;
}

export const DEFAULT_FREE_LIMITS: FreeTierAiLimits = {
  chat_quota_daily: 5,
  translation_quota_daily: 5,
  speaking_quota_daily: 5,
  writing_quota_daily: 5,
  listening_quota_daily: 5,
  reading_quota_daily: 5,
  grammar_quota_daily: 5,
  ipa_quota_daily: 5,
  diagnosis_quota_daily: DAILY_DIAGNOSIS_DEFAULT_FREE_LIMIT,
  chat_messages_limit: 30,
  context_token_limit: 1000,
  translation_quota_monthly: 5,
  evaluation_quota_monthly: 15,
  free_owned_decks_limit: 2,
  free_saved_decks_limit: 3,
};

@Injectable()
export class AiQuotaService {
  private readonly logger = new Logger(AiQuotaService.name);
  private freeLimitsCache: { value: FreeTierAiLimits; expiresAt: number } | null = null;
  private freeLimitsPending?: Promise<FreeTierAiLimits>;
  private static readonly FREE_LIMITS_CACHE_TTL_MS = 60_000;

  constructor(
    @InjectModel(AiUserQuota.name) private readonly quotaModel: Model<AiUserQuotaDocument>,
    @InjectModel(AiPremiumAccessLog.name) private readonly accessLogModel: Model<AiPremiumAccessLogDocument>,
    @InjectModel(AiQuotaAlert.name) private readonly alertModel: Model<AiQuotaAlertDocument>,
    @InjectModel(AiSetting.name) private readonly aiSettingModel: Model<AiSettingDocument>,
    @Optional() private readonly redisService?: RedisService,
    @Optional() private readonly discoveryClientService?: DiscoveryClientService,
  ) {}

  private async readPremiumFlagFromRedis(userId: string): Promise<boolean> {
    if (!this.redisService) return false;
    try {
      const cached = await this.redisService.get(`user:premium:${userId}`);
      if (cached) {
        if (typeof cached === 'string') {
          return cached === 'true' || cached === '1' || cached.includes('"is_premium":true');
        }
        if (typeof cached === 'object' && cached !== null && 'is_premium' in cached && Boolean((cached as Record<string, unknown>).is_premium)) {
          return true;
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Lỗi kiểm tra cache';
      this.logger.warn(`Could not check premium cache for user ${userId}: ${msg}`);
    }
    return false;
  }

  async isUserPremium(userId: string): Promise<boolean> {
    if (await this.readPremiumFlagFromRedis(userId)) return true;
    const quota = await this.quotaModel.findOne({ user_id: userId });
    return Boolean(quota?.is_premium);
  }

  async getFreeTierLimits(bypassCache = false): Promise<FreeTierAiLimits> {
    const now = Date.now();
    if (!bypassCache && this.freeLimitsCache && this.freeLimitsCache.expiresAt > now) {
      return this.freeLimitsCache.value;
    }
    if (!bypassCache && this.freeLimitsPending) {
      return this.freeLimitsPending;
    }
    const loader = (async (): Promise<FreeTierAiLimits> => {
      try {
        const setting = await this.aiSettingModel.findOne({ key: 'FREE_TIER_AI_LIMITS' }).lean();
        if (setting && setting.value) {
          const parsed = JSON.parse(setting.value);
          const resolved: FreeTierAiLimits = {
            ...Object.fromEntries(
              DAILY_LIMIT_FIELDS.map((key) => [key, this.validDailyLimit(parsed[key])]),
            ) as Pick<FreeTierAiLimits, typeof DAILY_LIMIT_FIELDS[number]>,
            diagnosis_quota_daily: this.validDailyLimit(parsed.diagnosis_quota_daily, DAILY_DIAGNOSIS_DEFAULT_FREE_LIMIT),
            chat_messages_limit: Number(parsed.chat_messages_limit) || DEFAULT_FREE_LIMITS.chat_messages_limit,
            context_token_limit: Number(parsed.context_token_limit) || DEFAULT_FREE_LIMITS.context_token_limit,
            translation_quota_monthly: Number(parsed.translation_quota_monthly) || DEFAULT_FREE_LIMITS.translation_quota_monthly,
            evaluation_quota_monthly: Number(parsed.evaluation_quota_monthly) || DEFAULT_FREE_LIMITS.evaluation_quota_monthly,
            free_owned_decks_limit: Math.max(1, Number(parsed.free_owned_decks_limit) || DEFAULT_FREE_LIMITS.free_owned_decks_limit),
            free_saved_decks_limit: Math.max(1, Number(parsed.free_saved_decks_limit) || DEFAULT_FREE_LIMITS.free_saved_decks_limit),
          };
          this.freeLimitsCache = { value: resolved, expiresAt: Date.now() + AiQuotaService.FREE_LIMITS_CACHE_TTL_MS };
          void this.redisService
            ?.set(
              'config:free_vocab_limits',
              {
                free_owned_decks_limit: resolved.free_owned_decks_limit,
                free_saved_decks_limit: resolved.free_saved_decks_limit,
              },
              86400,
            )
            .catch(() => null);
          void this.redisService
            ?.set(
              'config:free_practice_limits',
              {
                listening_quota_daily: resolved.listening_quota_daily,
                reading_quota_daily: resolved.reading_quota_daily,
                grammar_quota_daily: resolved.grammar_quota_daily,
                ipa_quota_daily: resolved.ipa_quota_daily,
              },
              86400,
            )
            .catch(() => null);
          return resolved;
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Lỗi đọc giới hạn miễn phí';
        this.logger.warn(`Error reading FREE_TIER_AI_LIMITS: ${msg}`);
      }
      this.freeLimitsCache = { value: DEFAULT_FREE_LIMITS, expiresAt: Date.now() + AiQuotaService.FREE_LIMITS_CACHE_TTL_MS };
      return DEFAULT_FREE_LIMITS;
    })();
    if (!bypassCache) this.freeLimitsPending = loader;
    try {
      return await loader;
    } finally {
      if (this.freeLimitsPending === loader) this.freeLimitsPending = undefined;
    }
  }

  async updateFreeTierLimits(limits: Partial<FreeTierAiLimits>, adminId?: string): Promise<FreeTierAiLimits> {
    const current = await this.getFreeTierLimits(true);
    const updated: FreeTierAiLimits = {
      ...Object.fromEntries(DAILY_LIMIT_FIELDS.map((key) => {
        if (limits[key] !== undefined) this.assertDailyLimit(limits[key]);
        return [key, limits[key] !== undefined ? Number(limits[key]) : current[key]];
      })) as Pick<FreeTierAiLimits, typeof DAILY_LIMIT_FIELDS[number]>,
      diagnosis_quota_daily: (() => {
        if (limits.diagnosis_quota_daily !== undefined) {
          this.assertDailyLimit(limits.diagnosis_quota_daily);
          return Number(limits.diagnosis_quota_daily);
        }
        return current.diagnosis_quota_daily;
      })(),
      chat_messages_limit: limits.chat_messages_limit !== undefined ? Number(limits.chat_messages_limit) : current.chat_messages_limit,
      context_token_limit: limits.context_token_limit !== undefined ? Number(limits.context_token_limit) : current.context_token_limit,
      translation_quota_monthly: limits.translation_quota_monthly !== undefined ? Number(limits.translation_quota_monthly) : current.translation_quota_monthly,
      evaluation_quota_monthly: limits.evaluation_quota_monthly !== undefined ? Number(limits.evaluation_quota_monthly) : current.evaluation_quota_monthly,
      free_owned_decks_limit:
        limits.free_owned_decks_limit !== undefined
          ? Math.max(1, Math.round(Number(limits.free_owned_decks_limit)))
          : current.free_owned_decks_limit,
      free_saved_decks_limit:
        limits.free_saved_decks_limit !== undefined
          ? Math.max(1, Math.round(Number(limits.free_saved_decks_limit)))
          : current.free_saved_decks_limit,
    };

    await this.aiSettingModel.findOneAndUpdate(
      { key: 'FREE_TIER_AI_LIMITS' },
      {
        key: 'FREE_TIER_AI_LIMITS',
        value: JSON.stringify(updated),
        description: 'Cấu hình hạn mức AI, Luyện tập và Bộ thẻ từ vựng mặc định cho học viên gói Miễn Phí',
        updated_by: adminId ? adminId : 'system',
      },
      { upsert: true, new: true },
    );

    await Promise.all([
      this.redisService
        ?.set(
          'config:free_vocab_limits',
          {
            free_owned_decks_limit: updated.free_owned_decks_limit,
            free_saved_decks_limit: updated.free_saved_decks_limit,
          },
          86400,
        )
        .catch(() => null),
      this.redisService
        ?.set(
          'config:free_practice_limits',
          {
            listening_quota_daily: updated.listening_quota_daily,
            reading_quota_daily: updated.reading_quota_daily,
            grammar_quota_daily: updated.grammar_quota_daily,
            ipa_quota_daily: updated.ipa_quota_daily,
          },
          86400,
        )
        .catch(() => null),
    ]);

    this.freeLimitsCache = { value: updated, expiresAt: Date.now() + AiQuotaService.FREE_LIMITS_CACHE_TTL_MS };
    return updated;
  }

  async getOrCreateUserQuota(userId: string, preloadedLimits?: FreeTierAiLimits): Promise<AiUserQuotaDocument> {
    const [redisPremium, freeLimits, existingQuota] = await Promise.all([
      this.readPremiumFlagFromRedis(userId),
      preloadedLimits ? Promise.resolve(preloadedLimits) : this.getFreeTierLimits(),
      this.quotaModel.findOne({ user_id: userId }),
    ]);
    const isPremium = redisPremium || Boolean(existingQuota?.is_premium);
    let quota = existingQuota;

    if (!quota) {
      const initialQuota = {
        user_id: userId,
        plan_name: isPremium ? 'Gói VIP Premium' : 'Gói Miễn Phí',
        is_premium: isPremium,
        plan_type: isPremium ? 'PREMIUM' : 'FREE',
        has_ai_evaluation: true,
        has_ai_translation: true,
        has_ai_chat: true,
        has_ai_tutor: true,
        evaluation_quota_monthly: isPremium ? 999999 : freeLimits.evaluation_quota_monthly,
        translation_quota_monthly: isPremium ? 999999 : freeLimits.translation_quota_monthly,
        chat_quota_monthly: isPremium ? 999999 : freeLimits.chat_messages_limit,
        chat_messages_limit: isPremium ? 999999 : freeLimits.chat_messages_limit,
        chat_unlimited: isPremium,
        translation_unlimited: isPremium,
        evaluation_unlimited: isPremium,
        context_token_limit: isPremium ? 8000 : freeLimits.context_token_limit,
        monthly_cost_limit_usd: isPremium ? 50.0 : 5.0,
      };
      try {
        quota = await this.quotaModel.findOneAndUpdate({ user_id: userId }, { $setOnInsert: initialQuota }, { upsert: true, new: true, setDefaultsOnInsert: true });
      } catch (error) {
        if (error.code !== 11000) throw error;
        quota = await this.quotaModel.findOne({ user_id: userId });
        if (!quota) throw error;
      }
    } else if (isPremium && !quota.is_premium) {
      quota.is_premium = true;
      quota.plan_type = 'PREMIUM';
      quota.plan_name = 'Gói VIP Premium';
      quota.chat_unlimited = true;
      quota.translation_unlimited = true;
      quota.evaluation_unlimited = true;
      quota.context_token_limit = 8000;
      await quota.save();
    }

    return quota;
  }

  async syncSubscriptionQuota(payload: {
    user_id: string;
    plan_slug: string;
    is_premium: boolean;
    expires_at?: string;
  }): Promise<void> {
    const { user_id, is_premium, plan_slug } = payload;
    const freeLimits = await this.getFreeTierLimits();

    let quota = await this.quotaModel.findOne({ user_id });
    if (!quota) {
      await this.quotaModel.create({
        user_id,
        plan_name: is_premium ? 'Gói VIP Premium' : 'Gói Miễn Phí',
        is_premium,
        plan_type: is_premium ? 'PREMIUM' : 'FREE',
        has_ai_evaluation: true,
        has_ai_translation: true,
        has_ai_chat: true,
        has_ai_tutor: true,
        evaluation_quota_monthly: is_premium ? 999999 : freeLimits.evaluation_quota_monthly,
        translation_quota_monthly: is_premium ? 999999 : freeLimits.translation_quota_monthly,
        chat_quota_monthly: is_premium ? 999999 : freeLimits.chat_messages_limit,
        chat_messages_limit: is_premium ? 999999 : freeLimits.chat_messages_limit,
        chat_unlimited: is_premium,
        translation_unlimited: is_premium,
        evaluation_unlimited: is_premium,
        context_token_limit: is_premium ? 8000 : freeLimits.context_token_limit,
        monthly_cost_limit_usd: is_premium ? 50.0 : 5.0,
      });
    } else {
      quota.is_premium = is_premium;
      quota.plan_type = is_premium ? 'PREMIUM' : 'FREE';
      quota.plan_name = is_premium ? (plan_slug === 'yearly' ? 'Gói VIP 1 Năm' : 'Gói VIP Premium') : 'Gói Miễn Phí';
      quota.chat_unlimited = is_premium;
      quota.translation_unlimited = is_premium;
      quota.evaluation_unlimited = is_premium;
      quota.context_token_limit = is_premium ? 8000 : freeLimits.context_token_limit;
      quota.evaluation_quota_monthly = is_premium ? 999999 : freeLimits.evaluation_quota_monthly;
      quota.translation_quota_monthly = is_premium ? 999999 : freeLimits.translation_quota_monthly;
      quota.chat_quota_monthly = is_premium ? 999999 : freeLimits.chat_messages_limit;
      quota.chat_messages_limit = is_premium ? 999999 : freeLimits.chat_messages_limit;
      await quota.save();
    }

    if (this.redisService) {
      if (is_premium) {
        const expiresMs = payload.expires_at ? new Date(payload.expires_at).getTime() : NaN;
        const ttlSeconds = Number.isFinite(expiresMs)
          ? Math.max(3600, Math.floor((expiresMs - Date.now()) / 1000))
          : 30 * 86400;
        await this.redisService.set(
          `user:premium:${user_id}`,
          JSON.stringify({ is_premium: true, tier: 'PREMIUM', expires_at: payload.expires_at || null }),
          ttlSeconds,
        );
      } else {
        await this.redisService.del(`user:premium:${user_id}`);
      }
      await this.redisService.del(`ai_quota:${user_id}`);
    }

    this.logger.log(`[AI Quota Sync] Đã đồng bộ hạn mức AI cho User: [${user_id}], Premium: [${is_premium}]`);
  }

  private validDailyLimit(value: unknown, fallback = DAILY_AI_DEFAULT_LIMIT) {
    const limit = Number(value);
    return Number.isInteger(limit) && limit >= 1 && limit <= 500 ? limit : fallback;
  }

  private assertDailyLimit(value: unknown) {
    const limit = Number(value);
    if (!Number.isInteger(limit) || limit < 1 || limit > 500) throw new BadRequestException('Hạn mức mỗi ngày phải là số nguyên từ 1 đến 500');
  }

  async getContextTokenLimit(userId: string): Promise<{ isPremium: boolean; contextTokenLimit: number }> {
    const freeLimits = await this.getFreeTierLimits();
    const quota = await this.getOrCreateUserQuota(userId, freeLimits);
    const contextTokenLimit = quota.is_premium
      ? (quota.context_token_limit && quota.context_token_limit >= 1000 ? quota.context_token_limit : 8000)
      : (quota.context_token_limit || freeLimits.context_token_limit);
    return { isPremium: quota.is_premium, contextTokenLimit };
  }

  async getInternalUserLimits(userId: string) {
    const [freeLimits, quota] = await Promise.all([
      this.getFreeTierLimits(),
      this.quotaModel.findOne({ user_id: userId }).lean(),
    ]);
    return {
      listening_quota_daily: this.validDailyLimit(quota?.listening_quota_daily ?? freeLimits.listening_quota_daily),
      reading_quota_daily: this.validDailyLimit(quota?.reading_quota_daily ?? freeLimits.reading_quota_daily),
      grammar_quota_daily: this.validDailyLimit(quota?.grammar_quota_daily ?? freeLimits.grammar_quota_daily),
      ipa_quota_daily: this.validDailyLimit(quota?.ipa_quota_daily ?? freeLimits.ipa_quota_daily),
      diagnosis_quota_daily: quota?.diagnosis_quota_daily !== undefined
        ? this.validDailyLimit(quota.diagnosis_quota_daily, DAILY_DIAGNOSIS_DEFAULT_FREE_LIMIT)
        : freeLimits.diagnosis_quota_daily,
      has_custom_diagnosis_limit: quota?.diagnosis_quota_daily !== undefined,
      owned_decks_limit: Math.max(1, Math.round(Number(quota?.owned_decks_limit ?? freeLimits.free_owned_decks_limit))),
      saved_decks_limit: Math.max(1, Math.round(Number(quota?.saved_decks_limit ?? freeLimits.free_saved_decks_limit))),
    };
  }

  private dailyStatus(quota: AiUserQuotaDocument, bucket: DailyAiBucket, limits: FreeTierAiLimits, now = new Date()) {
    const flag = bucket === 'chat' ? quota.chat_unlimited : bucket === 'translation' ? quota.translation_unlimited : quota.evaluation_unlimited;
    const unlimited = quota.is_premium || Boolean(flag);
    const limitKey = dailyAiLimitKey(bucket);
    const limit = this.validDailyLimit(quota[limitKey] ?? limits[limitKey]);
    const used = dailyAiUsed(quota, bucket, dailyAiWindow(now).day);
    return { used, limit: unlimited ? null : limit, remaining: unlimited ? 999999 : Math.max(0, limit - used), is_unlimited: unlimited,
      period: 'DAY' as const, resets_at: dailyAiWindow(now).resets_at };
  }

  private async reserveDailyQuota(quota: AiUserQuotaDocument, limits: FreeTierAiLimits, bucket: DailyAiBucket, feature: AiFeatureType,
    cost: number, source: string, sourceId?: string, context?: Record<string, unknown>) {
    const now = new Date(), window = dailyAiWindow(now), before = this.dailyStatus(quota, bucket, limits, now);
    let allowed = !quota.is_suspended && (feature !== 'EVALUATION' || quota.has_ai_evaluation) && (feature !== 'TRANSLATION' || quota.has_ai_translation);
    if (feature === 'CHAT' || feature === 'TUTOR') allowed = allowed && (feature === 'CHAT' ? quota.has_ai_chat : quota.has_ai_tutor);
    let reason = quota.is_suspended ? 'SUSPENDED' : allowed ? '' : 'FEATURE_DISABLED';
    let remaining = before.remaining;
    let used = before.used;
    if (allowed) {
      const reservation = dailyAiReservation(bucket, before.limit, now);
      const filter: Record<string, any> = { _id: quota._id, is_suspended: { $ne: true }, ...reservation.filter };
      if (feature === 'EVALUATION') filter.has_ai_evaluation = true;
      if (feature === 'TRANSLATION') filter.has_ai_translation = true;
      if (feature === 'CHAT') filter.has_ai_chat = true;
      if (feature === 'TUTOR') filter.has_ai_tutor = true;
      reservation.set.monthly_cost_used = { $add: [{ $ifNull: ['$monthly_cost_used', 0] }, cost] };
      if (bucket === 'chat') {
        reservation.set.chat_used_monthly = { $add: [{ $ifNull: ['$chat_used_monthly', 0] }, 1] };
        reservation.set.last_chat_date = now;
      } else if (bucket === 'translation') {
        reservation.set.translation_used_monthly = { $add: [{ $ifNull: ['$translation_used_monthly', 0] }, 1] };
        reservation.set.translation_used_total = { $add: [{ $ifNull: ['$translation_used_total', 0] }, 1] };
      } else {
        // Practice has its own daily allowance and does not spend the monthly Course/Exam/explanation allowance.
        reservation.set.evaluation_used_total = { $add: [{ $ifNull: ['$evaluation_used_total', 0] }, 1] };
      }
      const updated = await this.quotaModel.findOneAndUpdate(filter, [{ $set: reservation.set }], { new: true });
      if (!updated) { allowed = false; reason = 'QUOTA_EXCEEDED'; remaining = 0; }
      else { used = Number(updated[`${bucket}_used_daily`]); remaining = before.limit === null ? 999999 : Math.max(0, before.limit - used); }
    }
    const deducted = allowed && !before.is_unlimited ? 1 : 0;
    const log = await this.accessLogModel.create({ user_id: quota.user_id, is_premium: quota.is_premium, plan_type: quota.plan_type,
      feature_type: feature, feature_name: `AI_${feature}`, source_service: source, source_id: sourceId, exercise_context: context,
      audit_version: 2, access_granted: allowed, denial_reason: reason || undefined, estimated_cost_usd: cost,
      quota_bucket: bucket, quota_period: 'DAY', quota_limit: before.limit ?? undefined, quota_unlimited: before.is_unlimited,
      quota_before: before.is_unlimited ? undefined : remaining + deducted, quota_remaining: remaining, quota_used: deducted, quota_deducted: deducted });
    if (!allowed) {
      const names: Record<DailyAiBucket, string> = {
        chat: 'Gia sư AI',
        translation: 'dịch thuật AI',
        speaking: 'chấm Luyện nói',
        writing: 'chấm Luyện viết',
        reading_explanation: 'giải thích lỗi Reading/Test AI',
      };
      const message = reason === 'SUSPENDED' ? 'Tài khoản AI của bạn đang bị tạm khóa. Vui lòng liên hệ hỗ trợ.'
        : reason === 'FEATURE_DISABLED' ? 'Tính năng AI này chưa được bật cho tài khoản của bạn.'
          : `Bạn đã sử dụng hết ${before.limit} lượt ${names[bucket]} miễn phí hôm nay. Lượt được làm mới lúc 0 giờ Việt Nam ngày mai; bạn cũng có thể nâng cấp VIP để sử dụng không giới hạn.`;
      throw new ForbiddenException({ statusCode: 403, error_code: reason === 'QUOTA_EXCEEDED' ? 'AI_QUOTA_EXCEEDED' : 'AI_ACCESS_DENIED',
        message, quota_period: 'DAY', quota_bucket: bucket, quota_resets_at: window.resets_at });
    }
    return { accessLogId: String(log._id), isAllowed: true, isPremium: quota.is_premium, planType: quota.plan_type,
      remainingQuota: remaining, contextTokenLimit: quota.is_premium ? 8000 : quota.context_token_limit || limits.context_token_limit,
      limit: before.limit, period: 'DAY' as const, resets_at: window.resets_at };
  }

  private getCurrentMonthKey(date: Date = new Date()): string {
    return date.toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).slice(0, 7);
  }

  private checkAndResetMonthlyUsage(quota: AiUserQuotaDocument): boolean {
    const currentMonth = this.getCurrentMonthKey();
    const refDate = quota.last_reset_at || quota.last_chat_date || (quota as any).created_at;
    const lastMonth = refDate ? this.getCurrentMonthKey(new Date(refDate)) : null;

    if (lastMonth && lastMonth !== currentMonth) {
      quota.chat_used_today = 0;
      quota.chat_used_monthly = 0;
      quota.translation_used_monthly = 0;
      quota.evaluation_used_monthly = 0;
      quota.monthly_cost_used = 0;
      quota.last_reset_at = new Date();
      return true;
    }
    if (!quota.last_reset_at) {
      quota.last_reset_at = new Date();
      return true;
    }
    return false;
  }

  @Cron('0 0 1 * *', { name: 'monthly-ai-quota-reset', timeZone: 'Asia/Ho_Chi_Minh' })
  async handleMonthlyQuotaResetCron() {
    try {
      const result = await this.quotaModel.updateMany(
        { is_premium: false },
        {
          $set: {
            chat_used_today: 0,
            chat_used_monthly: 0,
            translation_used_monthly: 0,
            evaluation_used_monthly: 0,
            monthly_cost_used: 0,
            last_reset_at: new Date(),
          },
        },
      );
      this.logger.log(`[AI Quota Cron] Đã tự động reset hạn mức AI hàng tháng cho ${result.modifiedCount} học viên.`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error(`[AI Quota Cron] Lỗi khi reset hạn mức AI hàng tháng: ${msg}`);
    }
  }

  async getUserQuotaStatus(userId: string, includePractice = false) {
    const quota = await this.getOrCreateUserQuota(userId);
    const isPremium = quota.is_premium;
    const freeLimits = await this.getFreeTierLimits();

    const wasReset = this.checkAndResetMonthlyUsage(quota);
    if (wasReset) {
      await quota.save();
    }

    const contextLimit = isPremium
      ? (quota.context_token_limit && quota.context_token_limit >= 1000 ? quota.context_token_limit : 8000)
      : (quota.context_token_limit || freeLimits.context_token_limit);

    const evalUsedMonthly = quota.evaluation_used_monthly || 0;
    const window = dailyAiWindow();

    const diagRow = await this.quotaModel.db
      .collection<any>('practice_analysis_daily_quotas')
      .findOne({ _id: `${userId}:${window.day}` })
      .catch(() => null);
    const diagLimit = quota.diagnosis_quota_daily !== undefined
      ? this.validDailyLimit(quota.diagnosis_quota_daily, DAILY_DIAGNOSIS_DEFAULT_FREE_LIMIT)
      : isPremium
        ? DAILY_DIAGNOSIS_DEFAULT_PREMIUM_LIMIT
        : freeLimits.diagnosis_quota_daily;
    const diagUsed = Number(diagRow?.used || 0);

    const defaultPracticeSkills = {
      LISTENING: { used: 0, limit: isPremium ? null : this.validDailyLimit(quota.listening_quota_daily ?? freeLimits.listening_quota_daily), remaining: isPremium ? null : this.validDailyLimit(quota.listening_quota_daily ?? freeLimits.listening_quota_daily), is_unlimited: isPremium },
      READING: { used: 0, limit: isPremium ? null : this.validDailyLimit(quota.reading_quota_daily ?? freeLimits.reading_quota_daily), remaining: isPremium ? null : this.validDailyLimit(quota.reading_quota_daily ?? freeLimits.reading_quota_daily), is_unlimited: isPremium },
      GRAMMAR: { used: 0, limit: isPremium ? null : this.validDailyLimit(quota.grammar_quota_daily ?? freeLimits.grammar_quota_daily), remaining: isPremium ? null : this.validDailyLimit(quota.grammar_quota_daily ?? freeLimits.grammar_quota_daily), is_unlimited: isPremium },
      IPA: { used: 0, limit: isPremium ? null : this.validDailyLimit(quota.ipa_quota_daily ?? freeLimits.ipa_quota_daily), remaining: isPremium ? null : this.validDailyLimit(quota.ipa_quota_daily ?? freeLimits.ipa_quota_daily), is_unlimited: isPremium },
    };

    let practiceLimits = defaultPracticeSkills;
    if (includePractice && this.discoveryClientService) {
      try {
        const remote = await this.discoveryClientService.callService<{
          skills?: typeof defaultPracticeSkills;
        }>('practice', `/practice/daily-limits/${encodeURIComponent(userId)}`, { timeout: 3000 });
        if (remote?.skills) {
          practiceLimits = {
            LISTENING: remote.skills.LISTENING || defaultPracticeSkills.LISTENING,
            READING: remote.skills.READING || defaultPracticeSkills.READING,
            GRAMMAR: remote.skills.GRAMMAR || defaultPracticeSkills.GRAMMAR,
            IPA: remote.skills.IPA || defaultPracticeSkills.IPA,
          };
        }
      } catch {
        // Fallback về hạn mức đã cấu hình nếu practice-service tạm chưa phản hồi
      }
    }

    const ownedDeckLimit = Math.max(1, Math.round(Number(quota.owned_decks_limit ?? freeLimits.free_owned_decks_limit)));
    const savedDeckLimit = Math.max(1, Math.round(Number(quota.saved_decks_limit ?? freeLimits.free_saved_decks_limit)));

    return {
      user_id: userId,
      is_premium: isPremium,
      plan_type: quota.plan_type,
      period: 'DAY',
      timezone: 'Asia/Ho_Chi_Minh',
      resets_at: window.resets_at,
      chat: this.dailyStatus(quota, 'chat', freeLimits),
      translation: this.dailyStatus(quota, 'translation', freeLimits),
      practice_speaking: this.dailyStatus(quota, 'speaking', freeLimits),
      practice_writing: this.dailyStatus(quota, 'writing', freeLimits),
      reading_explanation: this.dailyStatus(quota, 'reading_explanation', freeLimits),
      diagnosis: {
        period: 'DAY' as const,
        resets_at: window.resets_at,
        used: diagUsed,
        limit: diagLimit,
        remaining: Math.max(0, diagLimit - diagUsed),
        is_unlimited: false,
      },
      practice_limits: practiceLimits,
      vocab_decks: {
        owned_limit: isPremium ? null : ownedDeckLimit,
        saved_limit: isPremium ? null : savedDeckLimit,
        is_unlimited: isPremium,
      },
      evaluation: {
        period: 'UNLIMITED',
        resets_at: nextMonthlyAiResetIso(),
        used: evalUsedMonthly,
        limit: null,
        remaining: 999999,
        is_unlimited: true,
      },
      context_token_limit: contextLimit,
    };
  }

  async getUserQuotaForAdmin(userId: string) {
    const quota = await this.getOrCreateUserQuota(userId);
    const status = await this.getUserQuotaStatus(userId, true);
    return {
      quota,
      status,
    };
  }

  async updateUserQuotaForAdmin(
    userId: string,
    updateData: {
      chat_quota_daily?: number;
      translation_quota_daily?: number;
      speaking_quota_daily?: number;
      writing_quota_daily?: number;
      listening_quota_daily?: number;
      reading_quota_daily?: number;
      grammar_quota_daily?: number;
      ipa_quota_daily?: number;
      diagnosis_quota_daily?: number;
      owned_decks_limit?: number;
      saved_decks_limit?: number;
      chat_messages_limit?: number;
      context_token_limit?: number;
      translation_quota_monthly?: number;
      evaluation_quota_monthly?: number;
      is_suspended?: boolean;
    },
  ) {
    const quota = await this.getOrCreateUserQuota(userId);

    for (const key of DAILY_LIMIT_FIELDS) {
      if (updateData[key] !== undefined) {
        this.assertDailyLimit(updateData[key]);
        quota[key] = Number(updateData[key]);
      }
    }

    if (updateData.diagnosis_quota_daily !== undefined) {
      this.assertDailyLimit(updateData.diagnosis_quota_daily);
      quota.diagnosis_quota_daily = Number(updateData.diagnosis_quota_daily);
    }
    if (updateData.owned_decks_limit !== undefined) {
      quota.owned_decks_limit = Math.max(1, Math.round(Number(updateData.owned_decks_limit)));
    }
    if (updateData.saved_decks_limit !== undefined) {
      quota.saved_decks_limit = Math.max(1, Math.round(Number(updateData.saved_decks_limit)));
    }

    if (updateData.chat_messages_limit !== undefined) {
      quota.chat_messages_limit = Number(updateData.chat_messages_limit);
      quota.chat_quota_monthly = Number(updateData.chat_messages_limit);
    }
    if (updateData.context_token_limit !== undefined) {
      quota.context_token_limit = Number(updateData.context_token_limit);
    }
    if (updateData.translation_quota_monthly !== undefined) {
      quota.translation_quota_monthly = Number(updateData.translation_quota_monthly);
    }
    if (updateData.evaluation_quota_monthly !== undefined) {
      quota.evaluation_quota_monthly = Number(updateData.evaluation_quota_monthly);
    }
    if (updateData.is_suspended !== undefined) {
      quota.is_suspended = Boolean(updateData.is_suspended);
    }

    await quota.save();

    const freeLimits = await this.getFreeTierLimits();
    await Promise.all([
      this.redisService
        ?.set(
          `user:practice_limits:${userId}`,
          {
            listening_quota_daily: this.validDailyLimit(quota.listening_quota_daily ?? freeLimits.listening_quota_daily),
            reading_quota_daily: this.validDailyLimit(quota.reading_quota_daily ?? freeLimits.reading_quota_daily),
            grammar_quota_daily: this.validDailyLimit(quota.grammar_quota_daily ?? freeLimits.grammar_quota_daily),
            ipa_quota_daily: this.validDailyLimit(quota.ipa_quota_daily ?? freeLimits.ipa_quota_daily),
          },
          3600,
        )
        .catch(() => null),
      this.redisService
        ?.set(
          `user:vocab_limits:${userId}`,
          {
            free_owned_decks_limit: Math.max(1, Math.round(Number(quota.owned_decks_limit ?? freeLimits.free_owned_decks_limit))),
            free_saved_decks_limit: Math.max(1, Math.round(Number(quota.saved_decks_limit ?? freeLimits.free_saved_decks_limit))),
          },
          3600,
        )
        .catch(() => null),
    ]);

    return this.getUserQuotaForAdmin(userId);
  }

  async resetUserQuota(userId: string) {
    const quota = await this.getOrCreateUserQuota(userId);
    const window = dailyAiWindow();
    quota.daily_quota_date = window.day;
    for (const bucket of DAILY_AI_BUCKETS) quota[`${bucket}_used_daily`] = 0;
    quota.chat_used_today = 0;
    quota.chat_used_monthly = 0;
    quota.translation_used_monthly = 0;
    quota.evaluation_used_monthly = 0;
    quota.monthly_cost_used = 0;
    quota.last_reset_at = new Date();
    await quota.save();

    await Promise.all([
      this.quotaModel.db
        .collection<any>('practice_analysis_daily_quotas')
        .updateOne(
          { _id: `${userId}:${window.day}` },
          { $set: { used: 0, reserved: 0, attempted: 0 } },
        )
        .catch(() => null),
      this.discoveryClientService
        ?.callService('practice', `/practice/admin/daily-limits/${encodeURIComponent(userId)}/reset`, {
          method: 'POST',
          timeout: 3000,
        })
        .catch(() => null),
    ]);

    return {
      success: true,
      user_id: userId,
      message: 'Đã reset toàn bộ lượt sử dụng AI & Luyện tập cho học viên thành công',
      quota: await this.getUserQuotaStatus(userId, true),
    };
  }

  async resetAllUsersQuota() {
    const now = new Date();
    const day = dailyAiWindow(now).day;
    const result = await this.quotaModel.updateMany(
      {},
      {
        $set: {
          daily_quota_date: day,
          chat_used_daily: 0,
          translation_used_daily: 0,
          speaking_used_daily: 0,
          writing_used_daily: 0,
          reading_explanation_used_daily: 0,
          chat_used_today: 0,
          chat_used_monthly: 0,
          translation_used_monthly: 0,
          evaluation_used_monthly: 0,
          monthly_cost_used: 0,
          last_reset_at: now,
        },
      },
    );

    await Promise.all([
      this.quotaModel.db
        .collection<any>('practice_analysis_daily_quotas')
        .updateMany({ day }, { $set: { used: 0, reserved: 0, attempted: 0 } })
        .catch(() => null),
      this.discoveryClientService
        ?.callService('practice', '/practice/admin/daily-limits/reset-all', {
          method: 'POST',
          timeout: 5000,
        })
        .catch(() => null),
    ]);

    return {
      success: true,
      message: 'Đã reset toàn bộ lượt sử dụng AI & Luyện tập cho toàn bộ học viên trong hệ thống thành công',
      modified_count: result.modifiedCount,
      reset_at: now,
    };
  }

  async checkAndDeductQuota(
    userId: string,
    featureType: AiFeatureType,
    estimatedCostUsd: number = 0.002,
    sourceService: string = 'DIRECT',
    sourceId?: string,
    exerciseContext?: Record<string, unknown>,
  ): Promise<{
    accessLogId?: string;
    isAllowed: boolean;
    isPremium: boolean;
    planType: string;
    remainingQuota: number;
    contextTokenLimit: number;
    limit: number | null;
    period?: 'DAY' | 'MONTH';
    resets_at?: string;
  }> {
    const freeLimits = await this.getFreeTierLimits();
    const quota = await this.getOrCreateUserQuota(userId, freeLimits);

    if (this.checkAndResetMonthlyUsage(quota)) {
      await quota.save();
    }

    const dailyBucket = dailyAiBucket(featureType, sourceService, exerciseContext);
    if (dailyBucket) return this.reserveDailyQuota(quota, freeLimits, dailyBucket, featureType, estimatedCostUsd, sourceService, sourceId, exerciseContext);

    // Chấm bài Course/Exam không giới hạn lượt vì học viên đã sở hữu khóa học hoặc tham gia bài thi.
    if (featureType === 'EVALUATION' && ['COURSE', 'EXAM'].includes(String(sourceService || '').toUpperCase())) {
      const allowed = !quota.is_suspended && quota.has_ai_evaluation;
      const denialReason = quota.is_suspended ? 'SUSPENDED' : allowed ? undefined : 'FEATURE_DISABLED';
      if (allowed) {
        await this.quotaModel.updateOne(
          { _id: quota._id },
          {
            $inc: {
              monthly_cost_used: estimatedCostUsd,
              evaluation_used_total: 1,
            },
          },
        );
      }
      const accessLog = await this.accessLogModel.create({
        audit_version: 2,
        quota_deducted: 0,
        quota_unlimited: true,
        quota_period: 'UNLIMITED',
        exercise_context: exerciseContext,
        user_id: userId,
        is_premium: quota.is_premium,
        plan_type: quota.plan_type,
        subscription_plan_id: quota.subscription_plan_id,
        feature_type: featureType,
        feature_name: `AI_${featureType}`,
        access_granted: allowed,
        denial_reason: denialReason,
        quota_remaining: 999999,
        quota_used: 0,
        source_service: sourceService,
        source_id: sourceId,
        estimated_cost_usd: estimatedCostUsd,
      });
      if (!allowed) {
        throw new ForbiddenException({
          statusCode: 403,
          error_code: 'AI_ACCESS_DENIED',
          message: quota.is_suspended
            ? 'Tài khoản AI của bạn đang bị tạm khóa. Vui lòng liên hệ hỗ trợ.'
            : 'Tính năng chấm bài AI này chưa được bật cho tài khoản của bạn.',
        });
      }
      return {
        accessLogId: String(accessLog._id),
        isAllowed: true,
        isPremium: quota.is_premium,
        planType: quota.plan_type,
        remainingQuota: 999999,
        contextTokenLimit: quota.is_premium ? 8000 : (quota.context_token_limit || freeLimits.context_token_limit),
        limit: null,
      };
    }

    const freeChatLimit = quota.chat_messages_limit || quota.chat_quota_monthly || freeLimits.chat_messages_limit;
    const freeTransLimit = quota.translation_quota_monthly || freeLimits.translation_quota_monthly;
    const freeEvalLimit = quota.evaluation_quota_monthly || freeLimits.evaluation_quota_monthly;
    const contextTokenLimit = quota.is_premium ? 8000 : (quota.context_token_limit || freeLimits.context_token_limit);

    let isAllowed = !quota.is_suspended;
    let denialReason = quota.is_suspended ? 'SUSPENDED' : '';
    let deducted = 0;
    let remainingQuota = 0;

    if (isAllowed) switch (featureType) {
      case 'EVALUATION':
        if (!quota.has_ai_evaluation) {
          isAllowed = false;
          denialReason = 'FEATURE_DISABLED';
        } else if (!quota.is_premium && !quota.evaluation_unlimited) {
          remainingQuota = Math.max(0, freeEvalLimit - (quota.evaluation_used_monthly || 0));
          if (remainingQuota <= 0) {
            isAllowed = false;
            denialReason = 'QUOTA_EXCEEDED';
          } else {
            deducted = 1;
            remainingQuota -= 1;
          }
        } else {
          remainingQuota = 999999;
        }
        break;

      case 'TRANSLATION':
        if (!quota.has_ai_translation) {
          isAllowed = false;
          denialReason = 'FEATURE_DISABLED';
        } else if (!quota.is_premium && !quota.translation_unlimited) {
          const used = quota.translation_used_monthly || 0;
          if (used >= freeTransLimit) {
            isAllowed = false;
            denialReason = 'QUOTA_EXCEEDED';
            remainingQuota = 0;
          } else {
            deducted = 1;
            remainingQuota = Math.max(0, freeTransLimit - used - 1);
          }
        } else {
          remainingQuota = 999999;
        }
        break;

      case 'CHAT':
      case 'TUTOR':
        if (!quota.is_premium && !quota.chat_unlimited) {
          const used = quota.chat_used_monthly ?? quota.chat_used_today ?? 0;
          if (used >= freeChatLimit) {
            isAllowed = false;
            denialReason = 'QUOTA_EXCEEDED';
            remainingQuota = 0;
          } else {
            deducted = 1;
            remainingQuota = Math.max(0, freeChatLimit - used - 1);
          }
        } else {
          remainingQuota = 999999;
        }
        break;
    }

    const unlimited = quota.is_premium || Boolean(featureType === 'EVALUATION' ? quota.evaluation_unlimited : featureType === 'TRANSLATION' ? quota.translation_unlimited : quota.chat_unlimited);
    const quotaLimit = featureType === 'EVALUATION' ? freeEvalLimit : featureType === 'TRANSLATION' ? freeTransLimit : freeChatLimit;
    if (isAllowed) {
      // Reserve one slot atomically, so concurrent requests cannot both consume the last slot.
      const isChat = ['CHAT', 'TUTOR'].includes(featureType);
      const counter = featureType === 'EVALUATION' ? 'evaluation_used_monthly' : featureType === 'TRANSLATION' ? 'translation_used_monthly' : 'chat_used_monthly';
      const current: any = { $ifNull: [`$${counter}`, 0] };
      const filter: Record<string, any> = { _id: quota._id };
      if (deducted) filter.$expr = { $lt: [current, quotaLimit] };
      const changes: Record<string, any> = { monthly_cost_used: { $add: [{ $ifNull: ['$monthly_cost_used', 0] }, estimatedCostUsd] } };
      if (deducted) {
        changes[counter] = { $add: [current, 1] };
        if (isChat) {
          changes.chat_used_today = changes[counter];
          changes.last_chat_date = new Date();
        } else {
          const total = featureType === 'EVALUATION' ? 'evaluation_used_total' : 'translation_used_total';
          changes[total] = { $add: [{ $ifNull: [`$${total}`, 0] }, 1] };
        }
      }
      const reserved = await this.quotaModel.findOneAndUpdate(filter, [{ $set: changes }], { new: true });
      if (!reserved) { isAllowed = false; deducted = 0; remainingQuota = 0; denialReason = 'QUOTA_EXCEEDED'; }
      else if (deducted) remainingQuota = Math.max(0, quotaLimit - Number(reserved[counter]));
    }
    const accessLog = await this.accessLogModel.create({
      audit_version: 1, quota_deducted: deducted, quota_unlimited: unlimited,
      quota_before: !unlimited && (isAllowed || denialReason === 'QUOTA_EXCEEDED') ? remainingQuota + deducted : undefined,
      quota_limit: unlimited ? undefined : quotaLimit,
      quota_period: 'MONTH',
      exercise_context: exerciseContext,
      user_id: userId,
      is_premium: quota.is_premium,
      plan_type: quota.plan_type,
      subscription_plan_id: quota.subscription_plan_id,
      feature_type: featureType,
      feature_name: `AI_${featureType}`,
      access_granted: isAllowed,
      denial_reason: denialReason ? denialReason : undefined,
      quota_remaining: remainingQuota,
      quota_used: deducted,
      source_service: sourceService,
      source_id: sourceId,
      estimated_cost_usd: estimatedCostUsd,
    });

    if (!isAllowed) {
      if (quota.is_suspended) throw new ForbiddenException('Tài khoản AI của bạn đang bị tạm khóa. Vui lòng liên hệ hỗ trợ.');
      if (featureType === 'EVALUATION') {
        throw new ForbiddenException(`Bạn đã sử dụng hết ${quotaLimit} lượt chấm bài & giải thích AI miễn phí trong tháng. Vui lòng nâng cấp VIP để sử dụng không giới hạn!`);
      }
      if (featureType === 'TRANSLATION') {
        throw new ForbiddenException(
          `Bạn đã sử dụng hết ${freeTransLimit} lượt dịch thuật AI miễn phí trong tháng. Vui lòng nâng cấp gói thành viên VIP để dịch thuật không giới hạn!`,
        );
      }
      throw new ForbiddenException(
        `Bạn đã sử dụng hết ${freeChatLimit} câu hỏi miễn phí trong tháng dành cho Gia sư AI. Vui lòng nâng cấp VIP để tiếp tục trò chuyện không giới hạn!`,
      );
    }

    return {
      accessLogId: String(accessLog._id),
      isAllowed: true,
      isPremium: quota.is_premium,
      planType: quota.plan_type,
      remainingQuota,
      contextTokenLimit,
      limit: unlimited ? null : quotaLimit,
      period: 'MONTH',
      resets_at: nextMonthlyAiResetIso(),
    };
  }
  async recordEvaluationRetry(userId: string, sourceService: string, sourceId?: string, exerciseContext?: Record<string, unknown>) {
    const quota = await this.getOrCreateUserQuota(userId);
    const bucket = dailyAiBucket('EVALUATION', sourceService, exerciseContext);
    const daily = bucket ? this.dailyStatus(quota, bucket, await this.getFreeTierLimits()) : null;
    const isCourseOrExam = ['COURSE', 'EXAM'].includes(String(sourceService || '').toUpperCase());
    const unlimited = isCourseOrExam || quota.is_premium || quota.evaluation_unlimited;
    const remaining = daily ? daily.remaining : unlimited ? 999999 : Math.max(0, quota.evaluation_quota_monthly - quota.evaluation_used_monthly);
    const log = await this.accessLogModel.create({ user_id: userId, is_premium: quota.is_premium, plan_type: quota.plan_type,
      feature_type: 'EVALUATION', feature_name: 'AI_EVALUATION_RETRY', access_granted: true,
      source_service: sourceService, source_id: sourceId, exercise_context: exerciseContext,
      quota_before: remaining, quota_remaining: remaining, quota_limit: daily ? daily.limit : unlimited ? undefined : quota.evaluation_quota_monthly,
      quota_unlimited: unlimited,
      quota_period: daily ? 'DAY' : isCourseOrExam ? 'UNLIMITED' : 'MONTH', quota_bucket: bucket || undefined,
      quota_deducted: 0, quota_used: 0, audit_version: 2, estimated_cost_usd: 0 });
    return String(log._id);
  }

  async recordExecution(accessLogId: string | undefined, result: {
    model?: string; input_tokens?: number; output_tokens?: number; cost_usd?: number;
    processing_time_ms?: number; success?: boolean; error?: string; metrics_estimated?: boolean; tokens_estimated?: boolean; cost_estimated?: boolean; finish_reason?: string; provider_model_version?: string; pricing_source?: string; pricing_version?: string;
  }, metadata: { cache_hit?: boolean; evaluation_id?: string; status?: string } = {}) {
    if (!accessLogId) return;
    try {
      await this.accessLogModel.updateOne({ _id: accessLogId }, { $set: { execution: {
        model: result.model || null, input_tokens: result.input_tokens ?? null,
        output_tokens: result.output_tokens ?? null, cost_usd: result.cost_usd ?? null,
        processing_time_ms: result.processing_time_ms ?? null,
        status: metadata.status || (result.success ? 'SUCCESS' : 'FAILED'),
        error: result.error?.slice(0, 500), cache_hit: Boolean(metadata.cache_hit),
        evaluation_id: metadata.evaluation_id, completed_at: new Date(), metrics_estimated: result.metrics_estimated ?? true,
        tokens_estimated: result.tokens_estimated ?? true, cost_estimated: result.cost_estimated ?? true,
        finish_reason: result.finish_reason, provider_model_version: result.provider_model_version, pricing_source: result.pricing_source, pricing_version: result.pricing_version,
      } } });
    } catch (error) { this.logger.error(`Không lưu được nhật ký kết quả AI: ${error instanceof Error ? error.message : 'unknown'}`); }
  }

}
