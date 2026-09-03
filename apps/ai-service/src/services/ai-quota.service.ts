/**
 * @file ai-quota.service.ts
 * @description Service xử lý các logic nghiệp vụ chính cho dịch vụ ai-quota
 */

import { ForbiddenException, Injectable, Logger, Optional } from '@nestjs/common';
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

export type AiFeatureType = 'EVALUATION' | 'TRANSLATION' | 'CHAT' | 'TUTOR' | 'RAG';

@Injectable()
export class AiQuotaService {
  private readonly logger = new Logger(AiQuotaService.name);

  constructor(
    @InjectModel(AiUserQuota.name) private readonly quotaModel: Model<AiUserQuotaDocument>,
    @InjectModel(AiPremiumAccessLog.name) private readonly accessLogModel: Model<AiPremiumAccessLogDocument>,
    @InjectModel(AiQuotaAlert.name) private readonly alertModel: Model<AiQuotaAlertDocument>,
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
          if (typeof cached === 'object' && (cached as any).is_premium) {
            return true;
          }
        }
      } catch (err: any) {
        this.logger.warn(`Could not check premium cache for user ${userId}: ${err.message}`);
      }
    }
    const quota = await this.quotaModel.findOne({ user_id: userId });
    return Boolean(quota?.is_premium);
  }

  async getOrCreateUserQuota(userId: string): Promise<AiUserQuotaDocument> {
    const isPremium = await this.isUserPremium(userId);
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
        evaluation_quota_monthly: isPremium ? 999999 : 15,
        translation_quota_monthly: isPremium ? 999999 : 5,
        chat_quota_monthly: isPremium ? 999999 : 5,
        chat_messages_limit: isPremium ? 999999 : 5,
        chat_unlimited: isPremium,
        translation_unlimited: isPremium,
        context_token_limit: isPremium ? 8000 : 1000,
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

  async getUserQuotaStatus(userId: string) {
    const quota = await this.getOrCreateUserQuota(userId);
    const isPremium = quota.is_premium;
    const chatLimit = 5;
    const transLimit = 5;

    return {
      user_id: userId,
      is_premium: isPremium,
      plan_type: quota.plan_type,
      chat: {
        used: quota.chat_used_monthly || 0,
        limit: isPremium ? null : chatLimit,
        remaining: isPremium ? 999999 : Math.max(0, chatLimit - (quota.chat_used_monthly || 0)),
        is_unlimited: isPremium,
      },
      translation: {
        used: quota.translation_used_monthly || 0,
        limit: isPremium ? null : transLimit,
        remaining: isPremium ? 999999 : Math.max(0, transLimit - (quota.translation_used_monthly || 0)),
        is_unlimited: isPremium,
      },
      context_token_limit: isPremium ? 8000 : 1000,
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
  }> {
    const quota = await this.getOrCreateUserQuota(userId);

    if (quota.is_suspended) {
      throw new ForbiddenException('Tài khoản AI của bạn đang bị tạm khóa. Vui lòng liên hệ hỗ trợ.');
    }

    let isAllowed = true;
    let denialReason = '';
    let remainingQuota = 0;
    const freeQuestionLimit = 5;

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
          if (used >= freeQuestionLimit) {
            isAllowed = false;
            denialReason = 'QUOTA_EXCEEDED';
            remainingQuota = 0;
          } else {
            quota.translation_used_monthly = used + 1;
            quota.translation_used_total = (quota.translation_used_total || 0) + 1;
            remainingQuota = Math.max(0, freeQuestionLimit - quota.translation_used_monthly);
          }
        } else {
          remainingQuota = 999999;
        }
        break;

      case 'CHAT':
      case 'TUTOR':
        if (!quota.is_premium && !quota.chat_unlimited) {
          const used = quota.chat_used_monthly || 0;
          if (used >= freeQuestionLimit) {
            isAllowed = false;
            denialReason = 'QUOTA_EXCEEDED';
            remainingQuota = 0;
          } else {
            quota.chat_used_monthly = used + 1;
            remainingQuota = Math.max(0, freeQuestionLimit - quota.chat_used_monthly);
          }
        } else {
          remainingQuota = 999999;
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
          'Bạn đã sử dụng hết 5 lượt dịch thuật miễn phí. Vui lòng nâng cấp gói thành viên Premium để dịch thuật không giới hạn!',
        );
      }
      throw new ForbiddenException(
        'Bạn đã sử dụng hết 5 câu hỏi miễn phí dành cho Gia sư AI. Vui lòng nâng cấp gói thành viên Premium để tiếp tục trò chuyện và học tập không giới hạn!',
      );
    }

    quota.monthly_cost_used += estimatedCostUsd;
    await quota.save();

    return {
      isAllowed: true,
      isPremium: quota.is_premium,
      planType: quota.plan_type,
      remainingQuota,
      contextTokenLimit: quota.is_premium ? 8000 : (quota.context_token_limit || 1000),
    };
  }
}
