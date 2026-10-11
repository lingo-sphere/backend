// Service quản lý hạn mức và định mức sử dụng AI cho học viên và hệ thống.
import { ForbiddenException, Injectable, Logger, Optional } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { RedisService } from '@libs/common/src/redis/redis.service';
import {
  AiPremiumAccessLog,
  AiPremiumAccessLogDocument,
  AiQuotaAlert,
  AiQuotaAlertDocument,
  AiUserQuota,
  AiUserQuotaDocument,
} from '@apps/ai-service/src/schemas/ai-user-quota.schema';
import { AiSetting, AiSettingDocument } from '@apps/ai-service/src/schemas/ai-setting.schema';

export type AiFeatureType = 'EVALUATION' | 'TRANSLATION' | 'CHAT' | 'TUTOR' | 'RAG';

export interface FreeTierAiLimits {
  chat_messages_limit: number;
  context_token_limit: number;
  translation_quota_monthly: number;
  evaluation_quota_monthly: number;
}

export const DEFAULT_FREE_LIMITS: FreeTierAiLimits = {
  chat_messages_limit: 5,
  context_token_limit: 1000,
  translation_quota_monthly: 5,
  evaluation_quota_monthly: 15,
};

@Injectable()
export class AiQuotaService {
  private readonly logger = new Logger(AiQuotaService.name);

  constructor(
    @InjectModel(AiUserQuota.name) private readonly quotaModel: Model<AiUserQuotaDocument>,
    @InjectModel(AiPremiumAccessLog.name) private readonly accessLogModel: Model<AiPremiumAccessLogDocument>,
    @InjectModel(AiQuotaAlert.name) private readonly alertModel: Model<AiQuotaAlertDocument>,
    @InjectModel(AiSetting.name) private readonly aiSettingModel: Model<AiSettingDocument>,
    @Optional() private readonly redisService?: RedisService,
  ) {}

  async isUserPremium(userId: string): Promise<boolean> {
    if (this.redisService) {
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
    }
    const quota = await this.quotaModel.findOne({ user_id: userId });
    return Boolean(quota?.is_premium);
  }

  async getFreeTierLimits(): Promise<FreeTierAiLimits> {
    try {
      const setting = await this.aiSettingModel.findOne({ key: 'FREE_TIER_AI_LIMITS' }).lean();
      if (setting && setting.value) {
        const parsed = JSON.parse(setting.value);
        return {
          chat_messages_limit: Number(parsed.chat_messages_limit) || DEFAULT_FREE_LIMITS.chat_messages_limit,
          context_token_limit: Number(parsed.context_token_limit) || DEFAULT_FREE_LIMITS.context_token_limit,
          translation_quota_monthly: Number(parsed.translation_quota_monthly) || DEFAULT_FREE_LIMITS.translation_quota_monthly,
          evaluation_quota_monthly: Number(parsed.evaluation_quota_monthly) || DEFAULT_FREE_LIMITS.evaluation_quota_monthly,
        };
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Lỗi đọc giới hạn miễn phí';
      this.logger.warn(`Error reading FREE_TIER_AI_LIMITS: ${msg}`);
    }
    return DEFAULT_FREE_LIMITS;
  }

  async updateFreeTierLimits(limits: Partial<FreeTierAiLimits>, adminId?: string): Promise<FreeTierAiLimits> {
    const current = await this.getFreeTierLimits();
    const updated: FreeTierAiLimits = {
      chat_messages_limit: limits.chat_messages_limit !== undefined ? Number(limits.chat_messages_limit) : current.chat_messages_limit,
      context_token_limit: limits.context_token_limit !== undefined ? Number(limits.context_token_limit) : current.context_token_limit,
      translation_quota_monthly: limits.translation_quota_monthly !== undefined ? Number(limits.translation_quota_monthly) : current.translation_quota_monthly,
      evaluation_quota_monthly: limits.evaluation_quota_monthly !== undefined ? Number(limits.evaluation_quota_monthly) : current.evaluation_quota_monthly,
    };

    await this.aiSettingModel.findOneAndUpdate(
      { key: 'FREE_TIER_AI_LIMITS' },
      {
        key: 'FREE_TIER_AI_LIMITS',
        value: JSON.stringify(updated),
        description: 'Cấu hình hạn mức AI mặc định cho học viên gói Miễn Phí',
        updated_by: adminId ? adminId : 'system',
      },
      { upsert: true, new: true },
    );

    return updated;
  }

  async getOrCreateUserQuota(userId: string): Promise<AiUserQuotaDocument> {
    const isPremium = await this.isUserPremium(userId);
    const freeLimits = await this.getFreeTierLimits();
    let quota = await this.quotaModel.findOne({ user_id: userId });

    if (!quota) {
      quota = await this.quotaModel.create({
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
        context_token_limit: isPremium ? 8000 : freeLimits.context_token_limit,
        monthly_cost_limit_usd: isPremium ? 50.0 : 5.0,
      });
    } else if (isPremium && !quota.is_premium) {
      quota.is_premium = true;
      quota.plan_type = 'PREMIUM';
      quota.plan_name = 'Gói VIP Premium';
      quota.chat_unlimited = true;
      quota.translation_unlimited = true;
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
        context_token_limit: is_premium ? 8000 : freeLimits.context_token_limit,
        monthly_cost_limit_usd: is_premium ? 50.0 : 5.0,
      });
    } else {
      quota.is_premium = is_premium;
      quota.plan_type = is_premium ? 'PREMIUM' : 'FREE';
      quota.plan_name = is_premium ? (plan_slug === 'yearly' ? 'Gói VIP 1 Năm' : 'Gói VIP Premium') : 'Gói Miễn Phí';
      quota.chat_unlimited = is_premium;
      quota.translation_unlimited = is_premium;
      quota.context_token_limit = is_premium ? 8000 : freeLimits.context_token_limit;
      quota.evaluation_quota_monthly = is_premium ? 999999 : freeLimits.evaluation_quota_monthly;
      quota.translation_quota_monthly = is_premium ? 999999 : freeLimits.translation_quota_monthly;
      quota.chat_quota_monthly = is_premium ? 999999 : freeLimits.chat_messages_limit;
      quota.chat_messages_limit = is_premium ? 999999 : freeLimits.chat_messages_limit;
      await quota.save();
    }

    if (this.redisService) {
      await this.redisService.set(`user:premium:${user_id}`, is_premium ? 'true' : 'false', 86400);
      await this.redisService.del(`ai_quota:${user_id}`);
    }

    this.logger.log(`[AI Quota Sync] Đã đồng bộ hạn mức AI cho User: [${user_id}], Premium: [${is_premium}]`);
  }

  private checkAndResetDailyUsage(quota: AiUserQuotaDocument): boolean {
    const todayStr = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
    const lastDateStr = quota.last_chat_date
      ? new Date(quota.last_chat_date).toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' })
      : null;

    if (lastDateStr !== todayStr) {
      quota.chat_used_today = 0;
      quota.chat_used_monthly = 0;
      return true;
    }
    return false;
  }

  @Cron('0 0 * * *', { name: 'daily-ai-quota-reset', timeZone: 'Asia/Ho_Chi_Minh' })
  async handleDailyQuotaResetCron() {
    try {
      const result = await this.quotaModel.updateMany(
        { is_premium: false },
        {
          $set: {
            chat_used_today: 0,
            chat_used_monthly: 0,
            last_reset_at: new Date(),
          },
        },
      );
      this.logger.log(`[AI Quota Cron] Đã tự động reset hạn mức 5 câu hỏi/ngày cho ${result.modifiedCount} học viên.`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error(`[AI Quota Cron] Lỗi khi reset hạn mức AI hàng ngày: ${msg}`);
    }
  }

  async getUserQuotaStatus(userId: string) {
    const quota = await this.getOrCreateUserQuota(userId);
    const isPremium = quota.is_premium;
    const freeLimits = await this.getFreeTierLimits();

    const wasReset = this.checkAndResetDailyUsage(quota);
    if (wasReset) {
      await quota.save();
    }

    const chatLimit = isPremium
      ? 999999
      : (quota.chat_messages_limit || quota.chat_quota_monthly || freeLimits.chat_messages_limit);
    const transLimit = isPremium
      ? 999999
      : (quota.translation_quota_monthly || freeLimits.translation_quota_monthly);
    const contextLimit = isPremium
      ? 8000
      : (quota.context_token_limit || freeLimits.context_token_limit);

    const chatUsedToday = quota.chat_used_today ?? quota.chat_used_monthly ?? 0;

    return {
      user_id: userId,
      is_premium: isPremium,
      plan_type: quota.plan_type,
      chat: {
        used: chatUsedToday,
        limit: isPremium ? null : chatLimit,
        remaining: isPremium ? 999999 : Math.max(0, chatLimit - chatUsedToday),
        is_unlimited: isPremium,
      },
      translation: {
        used: quota.translation_used_monthly || 0,
        limit: isPremium ? null : transLimit,
        remaining: isPremium ? 999999 : Math.max(0, transLimit - (quota.translation_used_monthly || 0)),
        is_unlimited: isPremium,
      },
      context_token_limit: contextLimit,
    };
  }

  async getUserQuotaForAdmin(userId: string) {
    const quota = await this.getOrCreateUserQuota(userId);
    const status = await this.getUserQuotaStatus(userId);
    return {
      quota,
      status,
    };
  }

  async updateUserQuotaForAdmin(
    userId: string,
    updateData: {
      chat_messages_limit?: number;
      context_token_limit?: number;
      translation_quota_monthly?: number;
      is_suspended?: boolean;
    },
  ) {
    const quota = await this.getOrCreateUserQuota(userId);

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
    if (updateData.is_suspended !== undefined) {
      quota.is_suspended = Boolean(updateData.is_suspended);
    }

    await quota.save();
    return this.getUserQuotaForAdmin(userId);
  }

  async resetUserQuota(userId: string) {
    const quota = await this.getOrCreateUserQuota(userId);
    quota.chat_used_today = 0;
    quota.chat_used_monthly = 0;
    quota.translation_used_monthly = 0;
    quota.evaluation_used_monthly = 0;
    quota.monthly_cost_used = 0;
    quota.last_reset_at = new Date();
    await quota.save();

    return {
      success: true,
      user_id: userId,
      message: 'Đã reset hạn mức sử dụng AI cho học viên thành công',
      quota: await this.getUserQuotaStatus(userId),
    };
  }

  async resetAllUsersQuota() {
    const now = new Date();
    const result = await this.quotaModel.updateMany(
      {},
      {
        $set: {
          chat_used_today: 0,
          chat_used_monthly: 0,
          translation_used_monthly: 0,
          evaluation_used_monthly: 0,
          monthly_cost_used: 0,
          last_reset_at: now,
        },
      },
    );

    return {
      success: true,
      message: 'Đã reset hạn mức sử dụng AI cho toàn bộ học viên trong hệ thống thành công',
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
  ): Promise<{
    isAllowed: boolean;
    isPremium: boolean;
    planType: string;
    remainingQuota: number;
    contextTokenLimit: number;
    limit: number | null;
  }> {
    const quota = await this.getOrCreateUserQuota(userId);

    if (quota.is_suspended) {
      throw new ForbiddenException('Tài khoản AI của bạn đang bị tạm khóa. Vui lòng liên hệ hỗ trợ.');
    }

    const freeLimits = await this.getFreeTierLimits();
    const freeChatLimit = quota.chat_messages_limit || quota.chat_quota_monthly || freeLimits.chat_messages_limit;
    const freeTransLimit = quota.translation_quota_monthly || freeLimits.translation_quota_monthly;
    const contextTokenLimit = quota.is_premium ? 8000 : (quota.context_token_limit || freeLimits.context_token_limit);

    let isAllowed = true;
    let denialReason = '';
    let remainingQuota = 0;

    switch (featureType) {
      case 'EVALUATION':
        if (!quota.has_ai_evaluation) {
          isAllowed = false;
          denialReason = 'FEATURE_DISABLED';
        } else if (!quota.is_premium && !quota.evaluation_unlimited) {
          remainingQuota = Math.max(0, quota.evaluation_quota_monthly - quota.evaluation_used_monthly);
          if (remainingQuota <= 0) {
            isAllowed = false;
            denialReason = 'QUOTA_EXCEEDED';
          } else {
            quota.evaluation_used_monthly += 1;
            quota.evaluation_used_total += 1;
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
            quota.translation_used_monthly = used + 1;
            quota.translation_used_total = (quota.translation_used_total || 0) + 1;
            remainingQuota = Math.max(0, freeTransLimit - quota.translation_used_monthly);
          }
        } else {
          remainingQuota = 999999;
        }
        break;

      case 'CHAT':
      case 'TUTOR':
        if (!quota.is_premium && !quota.chat_unlimited) {
          this.checkAndResetDailyUsage(quota);
          const used = quota.chat_used_today ?? quota.chat_used_monthly ?? 0;
          if (used >= freeChatLimit) {
            isAllowed = false;
            denialReason = 'QUOTA_EXCEEDED';
            remainingQuota = 0;
          } else {
            quota.chat_used_today = used + 1;
            quota.chat_used_monthly = quota.chat_used_today;
            quota.last_chat_date = new Date();
            remainingQuota = Math.max(0, freeChatLimit - quota.chat_used_today);
          }
        } else {
          remainingQuota = 999999;
          quota.last_chat_date = new Date();
        }
        break;
    }

    await this.accessLogModel.create({
      user_id: userId,
      is_premium: quota.is_premium,
      plan_type: quota.plan_type,
      subscription_plan_id: quota.subscription_plan_id,
      feature_type: featureType,
      feature_name: `AI_${featureType}`,
      access_granted: isAllowed,
      denial_reason: denialReason ? denialReason : undefined,
      quota_remaining: remainingQuota,
      quota_used: 1,
      source_service: sourceService,
      source_id: sourceId,
      estimated_cost_usd: estimatedCostUsd,
    });

    if (!isAllowed) {
      if (featureType === 'TRANSLATION') {
        throw new ForbiddenException(
          `Bạn đã sử dụng hết ${freeTransLimit} lượt dịch thuật miễn phí. Vui lòng nâng cấp gói thành viên Premium để dịch thuật không giới hạn!`,
        );
      }
      throw new ForbiddenException(
        `Bạn đã sử dụng hết ${freeChatLimit} câu hỏi miễn phí trong ngày dành cho Gia sư AI. Vui lòng quay lại vào ngày mai hoặc nâng cấp VIP để tiếp tục học tập không giới hạn!`,
      );
    }

    quota.monthly_cost_used += estimatedCostUsd;
    await quota.save();

    return {
      isAllowed: true,
      isPremium: quota.is_premium,
      planType: quota.plan_type,
      remainingQuota,
      contextTokenLimit,
      limit: quota.is_premium ? null : freeChatLimit,
    };
  }
}
