/**
 * @file ai-quota.service.ts
 * @description Service xử lý các logic nghiệp vụ chính cho dịch vụ ai-quota
 */

import { ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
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
  ) {}

  async getOrCreateUserQuota(userId: string): Promise<AiUserQuotaDocument> {
    let quota = await this.quotaModel.findOne({ user_id: userId });
    if (!quota) {
      quota = await this.quotaModel.create({
        user_id: userId,
        plan_name: 'Gói Miễn Phí',
        is_premium: false,
        plan_type: 'FREE',
        has_ai_evaluation: true,
        has_ai_translation: true,
        has_ai_chat: true,
        has_ai_tutor: false,
        evaluation_quota_monthly: 15,
        translation_quota_monthly: 50,
        chat_quota_monthly: 30,
        monthly_cost_limit_usd: 5.0,
      });
    }
    return quota;
  }

  async checkAndDeductQuota(
    userId: string,
    featureType: AiFeatureType,
    estimatedCostUsd: number = 0.002,
    sourceService: string = 'DIRECT',
    sourceId?: string,
  ): Promise<{ isAllowed: boolean; isPremium: boolean; planType: string; remainingQuota: number }> {
    const quota = await this.getOrCreateUserQuota(userId);

    if (quota.is_suspended) {
      throw new ForbiddenException('Tài khoản AI của bạn đang bị tạm khóa. Vui lòng liên hệ hỗ trợ.');
    }

    let isAllowed = true;
    let denialReason = '';
    let remainingQuota = 0;

    switch (featureType) {
      case 'EVALUATION':
        if (!quota.has_ai_evaluation) {
          isAllowed = false;
          denialReason = 'FEATURE_DISABLED';
        } else if (!quota.evaluation_unlimited) {
          remainingQuota = Math.max(0, quota.evaluation_quota_monthly - quota.evaluation_used_monthly);
          if (remainingQuota <= 0) {
            isAllowed = false;
            denialReason = 'QUOTA_EXCEEDED';
          } else {
            quota.evaluation_used_monthly += 1;
            quota.evaluation_used_total += 1;
            remainingQuota -= 1;
          }
        }
        break;

      case 'TRANSLATION':
        if (!quota.has_ai_translation) {
          isAllowed = false;
          denialReason = 'FEATURE_DISABLED';
        } else if (!quota.translation_unlimited) {
          remainingQuota = Math.max(0, quota.translation_quota_monthly - quota.translation_used_monthly);
          if (remainingQuota <= 0) {
            isAllowed = false;
            denialReason = 'QUOTA_EXCEEDED';
          } else {
            quota.translation_used_monthly += 1;
            quota.translation_used_total += 1;
            remainingQuota -= 1;
          }
        }
        break;

      case 'CHAT':
      case 'TUTOR':
        if (featureType === 'TUTOR' && !quota.has_ai_tutor && !quota.is_premium) {
          isAllowed = false;
          denialReason = 'NOT_PREMIUM';
        } else if (!quota.chat_unlimited) {
          remainingQuota = Math.max(0, quota.chat_quota_monthly - quota.chat_used_monthly);
          if (remainingQuota <= 0) {
            isAllowed = false;
            denialReason = 'QUOTA_EXCEEDED';
          } else {
            quota.chat_used_monthly += 1;
            remainingQuota -= 1;
          }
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
      if (denialReason === 'NOT_PREMIUM') {
        throw new ForbiddenException('Tính năng Gia sư AI chuyên sâu chỉ dành cho tài khoản Học viên Premium!');
      }
      throw new ForbiddenException(
        `Bạn đã sử dụng hết hạn ngạch AI ${featureType} trong tháng này (${quota.evaluation_used_monthly}/${quota.evaluation_quota_monthly}). Vui lòng nâng cấp gói để tiếp tục!`,
      );
    }

    quota.monthly_cost_used += estimatedCostUsd;
    await quota.save();

    return {
      isAllowed: true,
      isPremium: quota.is_premium,
      planType: quota.plan_type,
      remainingQuota,
    };
  }
}
