// Service xử lý chu kỳ đăng ký gói cước người dùng, kích hoạt gói VIP và quản lý lịch sử gói cước.

import { BadRequestException, ForbiddenException, forwardRef, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { OutboxService, RedisService } from '@libs/common/src';
import { PlanType, SubscriptionPlan, SubscriptionPlanModel } from '@apps/user-service/src/schemas/subscription-plan.schema';
import { UserSubscription, UserSubscriptionModel } from '@apps/user-service/src/schemas/user-subscription.schema';
import { SubscriptionHistory, SubscriptionHistoryModel } from '@apps/user-service/src/schemas/subscription-history.schema';
import { SubscriptionEvent, SubscriptionEventModel } from '@apps/user-service/src/schemas/subscription-event.schema';
import { UserProfile, UserProfileModel } from '@apps/user-service/src/schemas/user-profile.schema';
import { CreateSubscriptionPlanDto, UpdateSubscriptionPlanDto } from '@apps/user-service/src/dto/subscription-plan.dto';
import { CancelSubscriptionDto, SubscribePlanDto } from '@apps/user-service/src/dto/user-subscription.dto';
import { CreatePaymentOrderDto, SePayWebhookDto } from '@apps/user-service/src/dto/payment-order.dto';
import { SubscriptionPlanService } from '@apps/user-service/src/services/subscription-plan.service';
import { PaymentOrderService } from '@apps/user-service/src/services/payment-order.service';

@Injectable()
export class UserSubscriptionService {
  constructor(
    @InjectModel(SubscriptionPlan.name) private readonly planModel: SubscriptionPlanModel,
    @InjectModel(UserSubscription.name) private readonly subscriptionModel: UserSubscriptionModel,
    @InjectModel(SubscriptionHistory.name) private readonly subscriptionHistoryModel: SubscriptionHistoryModel,
    @InjectModel(SubscriptionEvent.name) private readonly subscriptionEventModel: SubscriptionEventModel,
    @InjectModel(UserProfile.name) private readonly userProfileModel: UserProfileModel,
    private readonly subscriptionPlanService: SubscriptionPlanService,
    @Inject(forwardRef(() => PaymentOrderService))
    private readonly paymentOrderService: PaymentOrderService,
    private readonly redisService: RedisService,
    private readonly outboxService: OutboxService,
  ) {}

  async seedDefaultPlans(): Promise<void> {
    return this.subscriptionPlanService.seedDefaultPlans();
  }

  async createSubscriptionPlan(dto: CreateSubscriptionPlanDto) {
    return this.subscriptionPlanService.createSubscriptionPlan(dto);
  }

  async getAllSubscriptionPlans() {
    return this.subscriptionPlanService.getAllSubscriptionPlans();
  }

  async getAdminSubscriptionPlans() {
    return this.subscriptionPlanService.getAdminSubscriptionPlans();
  }

  async updateSubscriptionPlan(planId: string, dto: UpdateSubscriptionPlanDto) {
    return this.subscriptionPlanService.updateSubscriptionPlan(planId, dto);
  }

  async getSubscriptionPlanBySlug(slug: string) {
    return this.subscriptionPlanService.getSubscriptionPlanBySlug(slug);
  }

  async createPaymentOrder(userId: string, dto: CreatePaymentOrderDto) {
    return this.paymentOrderService.createPaymentOrder(userId, dto);
  }

  async getPaymentOrderStatus(orderCode: string) {
    return this.paymentOrderService.getPaymentOrderStatus(orderCode);
  }

  async simulatePaymentOrder(orderCode: string, amount?: number) {
    return this.paymentOrderService.simulatePaymentOrder(orderCode, amount);
  }

  async getAllOrders(query: { page?: number; limit?: number; status?: string; search?: string }) {
    return this.paymentOrderService.getAllOrders(query);
  }

  async handleSePayWebhook(authHeader: string | undefined, payload: SePayWebhookDto) {
    return this.paymentOrderService.handleSePayWebhook(authHeader, payload);
  }

  async subscribePlan(userId: string, dto: SubscribePlanDto) {
    const { plan_slug, billing_cycle, payment_method, payment_id } = dto;
    const cleanSlug = (plan_slug || '').toLowerCase();
    const cycleSlugMap: Record<string, string> = {
      MONTHLY: 'vip-1-month',
      QUARTERLY: 'vip-3-month',
      YEARLY: 'vip-1-year',
      LIFETIME: 'vip-lifetime',
    };
    const targetCycleSlug = cycleSlugMap[billing_cycle] || (cleanSlug !== 'free' && cleanSlug !== 'premium' && cleanSlug !== 'vip' ? cleanSlug : 'vip-1-month');

    let plan = await this.planModel.findOne({ slug: cleanSlug, is_active: true });
    if (!plan) {
      plan = await this.planModel.findOne({ slug: targetCycleSlug, is_active: true });
    }
    if (!plan && (cleanSlug === 'premium' || cleanSlug === 'vip')) {
      plan = await this.planModel.findOne({ slug: cycleSlugMap[billing_cycle] || 'vip-1-month', is_active: true });
    }
    if (!plan) {
      plan = await this.planModel.findOne({ plan_type: PlanType.PREMIUM, is_active: true });
    }
    if (!plan) {
      throw new NotFoundException(`Không tìm thấy gói dịch vụ hoặc gói dịch vụ đã ngừng kích hoạt: ${plan_slug}`);
    }

    const cycleDbPlan = (await this.planModel.findOne({ slug: targetCycleSlug })) || plan;

    const price = cycleDbPlan?.price || (billing_cycle === 'QUARTERLY' ? 169000 : billing_cycle === 'YEARLY' ? 499000 : billing_cycle === 'LIFETIME' ? 1849000 : 79000);
    const durationDays = cycleDbPlan?.duration_days || (billing_cycle === 'QUARTERLY' ? 90 : billing_cycle === 'YEARLY' ? 365 : billing_cycle === 'LIFETIME' ? 36500 : 30);

    if (
      plan.plan_type !== PlanType.FREE &&
      price > 0 &&
      (!payment_id ||
        (!payment_id.startsWith('SEPAY_') &&
          !payment_id.startsWith('TEST_') &&
          !payment_id.startsWith('ADMIN_')))
    ) {
      throw new ForbiddenException('Gói dịch vụ có phí yêu cầu tạo đơn hàng và thanh toán qua cổng SePay');
    }

    const now = Date.now();
    let baseTime = now;
    const existingSub = await this.subscriptionModel.findOne({ user_id: userId, status: 'ACTIVE' });
    if (existingSub && existingSub.expires_at && existingSub.expires_at.getTime() > now && billing_cycle !== 'LIFETIME') {
      baseTime = existingSub.expires_at.getTime();
    }

    const expiresAt = billing_cycle === 'LIFETIME'
      ? new Date('2099-12-31T23:59:59.999Z')
      : new Date(baseTime + durationDays * 24 * 60 * 60 * 1000);

    const quotaSnapshot = {
      plan_slug: plan.slug,
      plan_name: plan.name_vi,
      tier: plan.tier,
      billing_cycle,
      ai_evaluation_quota_monthly: plan.ai_evaluation_quota_monthly || 9999,
      ai_evaluation_unlimited: true,
      ai_translation_quota_monthly: plan.ai_translation_quota_monthly || 9999,
      ai_translation_unlimited: true,
      ai_chat_quota_monthly: plan.ai_chat_quota_monthly || 9999,
      ai_chat_unlimited: true,
      has_full_toeic_access: true,
    };

    const subscription = await this.subscriptionModel.findOneAndUpdate(
      { user_id: userId },
      {
        $set: {
          plan_id: plan._id,
          billing_cycle,
          price_paid: price,
          status: 'ACTIVE',
          started_at: new Date(),
          expires_at: expiresAt,
          auto_renew: billing_cycle !== 'LIFETIME',
          payment_method: payment_method || 'VNPAY',
          payment_id: payment_id || `PAY_${Date.now()}`,
          ai_evaluation_quota_period: 9999,
          ai_evaluation_unlimited: true,
          ai_translation_quota_period: 9999,
          ai_translation_unlimited: true,
          ai_chat_quota_period: 9999,
          ai_chat_unlimited: true,
          quota_snapshot: quotaSnapshot,
        },
      },
      { upsert: true, new: true },
    );

    await this.userProfileModel.findOneAndUpdate(
      { user_id: userId },
      {
        $set: {
          is_premium: true,
          current_subscription_id: subscription._id.toString(),
          current_plan_slug: plan.slug,
          subscription_expires_at: expiresAt,
          subscription_plan: billing_cycle,
        },
      },
    );

    await this.redisService.set(
      `user:premium:${userId}`,
      {
        is_premium: true,
        tier: 'PREMIUM',
        billing_cycle,
        expires_at: expiresAt.toISOString(),
      },
      durationDays * 86400,
    );

    await this.subscriptionHistoryModel.create({
      user_id: userId,
      subscription_id: subscription._id,
      action_type: 'START',
      to_plan_id: plan._id.toString(),
      to_plan_type: plan.plan_type,
      price_paid: price,
      billing_cycle,
      quota_after: quotaSnapshot,
      payment_id: payment_id || `PAY_${Date.now()}`,
      payment_status: 'PAID',
    });

    await this.subscriptionEventModel.create({
      user_id: userId,
      subscription_id: subscription._id.toString(),
      event_type: 'CREATED',
      plan_id: plan._id.toString(),
      plan_slug: plan.slug,
      plan_type: plan.plan_type,
      is_premium: true,
      ai_quotas_snapshot: quotaSnapshot,
      effective_at: new Date(),
      expires_at: expiresAt,
      synced_to_ai_service: true,
      synced_to_ai_at: new Date(),
    });

    await this.outboxService.createEvent('ai_quota_queue', 'SUBSCRIPTION_UPDATED', {
      event: 'SUBSCRIPTION_UPDATED',
      user_id: userId,
      plan_slug: plan.slug,
      is_premium: true,
      billing_cycle,
      expires_at: expiresAt.toISOString(),
      ai_quotas: quotaSnapshot,
      timestamp: new Date().toISOString(),
    });

    await this.paymentOrderService.clearCourseCheckoutForVip(
      userId,
      subscription._id.toString(),
      expiresAt,
    );

    const userProfile = await this.userProfileModel.findOne({ user_id: userId });

    await this.outboxService.createEvent('notification_queue', 'PAYMENT_SUCCESS', {
      event: 'PAYMENT_SUCCESS',
      user_id: userId,
      email: userProfile?.email,
      full_name: userProfile?.full_name,
      plan_slug: plan.slug,
      plan_name: plan.name_vi,
      billing_cycle,
      amount: price,
      expires_at: expiresAt.toISOString(),
      timestamp: new Date().toISOString(),
    });

    return {
      success: true,
      message: 'Kích hoạt thành công gói LingoSphere Premium!',
      subscription,
      expires_at: expiresAt,
      plan,
    };
  }

  async getUserSubscription(userId: string) {
    const sub = await this.subscriptionModel.findOne({ user_id: userId }).populate('plan_id').exec();
    if (!sub) return { status: 'FREE', plan_slug: 'free', is_premium: false };

    const now = Date.now();
    if (sub.status === 'ACTIVE' && sub.expires_at && sub.expires_at.getTime() < now) {
      sub.status = 'EXPIRED';
      await sub.save();
      await this.userProfileModel.findOneAndUpdate(
        { user_id: userId },
        { $set: { is_premium: false, current_plan_slug: 'free' } },
      );
      await this.redisService.del(`user:premium:${userId}`);
      return { status: 'EXPIRED', plan_slug: 'free', is_premium: false, expires_at: sub.expires_at };
    }

    return {
      ...sub.toObject(),
      is_premium: sub.status === 'ACTIVE',
    };
  }

  async cancelUserSubscription(userId: string, dto: CancelSubscriptionDto) {
    const { reason } = dto;
    const sub = await this.subscriptionModel.findOne({ user_id: userId, status: 'ACTIVE' });
    if (!sub) throw new NotFoundException('Không tìm thấy gói đăng ký đang hoạt động');

    sub.status = 'CANCELLED';
    sub.cancelled_at = new Date();
    sub.auto_renew = false;
    await sub.save();

    await this.subscriptionHistoryModel.create({
      user_id: userId,
      subscription_id: sub._id,
      action_type: 'CANCEL',
      reason: reason ? reason : 'User requested cancellation',
    });

    await Promise.all([
      this.userProfileModel
        .updateOne(
          { user_id: userId },
          { $set: { is_premium: false, current_plan_slug: 'free', subscription_expires_at: null } },
        )
        .exec(),
      this.redisService.del(`user:premium:${userId}`).catch(() => null),
    ]);

    await this.outboxService.createEvent('ai_quota_queue', 'SUBSCRIPTION_UPDATED', {
      event: 'SUBSCRIPTION_UPDATED',
      user_id: userId,
      plan_slug: 'free',
      is_premium: false,
      timestamp: new Date().toISOString(),
    });

    return sub;
  }

  async adminSetUserPlan(userId: string, planSlug: string, adminId?: string) {
    const cleanSlug = (planSlug || 'free').toLowerCase().trim();
    const vipCycleMap: Record<string, 'MONTHLY' | 'QUARTERLY' | 'YEARLY' | 'LIFETIME'> = {
      'vip-1-month': 'MONTHLY',
      'vip-3-month': 'QUARTERLY',
      'vip-1-year': 'YEARLY',
      'vip-lifetime': 'LIFETIME',
    };

    if (cleanSlug === 'free') {
      const activeSub = await this.subscriptionModel.findOne({ user_id: userId, status: 'ACTIVE' });
      if (activeSub) {
        activeSub.status = 'CANCELLED';
        activeSub.cancelled_at = new Date();
        activeSub.auto_renew = false;
        await activeSub.save();

        await this.subscriptionHistoryModel.create({
          user_id: userId,
          subscription_id: activeSub._id,
          action_type: 'CANCEL',
          reason: `Admin (${adminId || 'system'}) hạ gói về Miễn phí`,
        });
      }

      await Promise.all([
        this.userProfileModel
          .updateOne(
            { user_id: userId },
            {
              $set: {
                is_premium: false,
                current_plan_slug: 'free',
                subscription_expires_at: null,
                subscription_plan: null,
              },
            },
          )
          .exec(),
        this.redisService.del(`user:premium:${userId}`).catch(() => null),
        this.redisService.del(`user:profile:${userId}`).catch(() => null),
      ]);

      await this.outboxService.createEvent('ai_quota_queue', 'SUBSCRIPTION_UPDATED', {
        event: 'SUBSCRIPTION_UPDATED',
        user_id: userId,
        plan_slug: 'free',
        is_premium: false,
        timestamp: new Date().toISOString(),
      });

      return {
        user_id: userId,
        is_premium: false,
        plan_slug: 'free',
        expires_at: null,
      };
    }

    const billingCycle = vipCycleMap[cleanSlug];
    if (!billingCycle) {
      throw new BadRequestException(
        'Gói không hợp lệ. Chỉ hỗ trợ: free, vip-1-month, vip-3-month, vip-1-year, vip-lifetime',
      );
    }

    const result = await this.subscribePlan(userId, {
      plan_slug: cleanSlug,
      billing_cycle: billingCycle as any,
      payment_method: 'ADMIN_GRANT',
      payment_id: `ADMIN_${adminId || 'SYS'}_${Date.now()}`,
    });

    await this.redisService.del(`user:profile:${userId}`).catch(() => null);

    return {
      user_id: userId,
      is_premium: true,
      plan_slug: cleanSlug,
      billing_cycle: billingCycle,
      expires_at: result.subscription?.expires_at || null,
    };
  }

  async getSubscriptionHistory(userId: string) {
    return this.subscriptionHistoryModel.find({ user_id: userId }).sort({ created_at: -1 }).exec();
  }

  async resetUserSubscriptions(userId: string) {
    if (!userId) {
      return { success: false, message: 'Thiếu userId' };
    }
    await Promise.all([
      this.subscriptionModel.deleteMany({ user_id: userId }).exec(),
      this.subscriptionHistoryModel.deleteMany({ user_id: userId }).exec(),
      this.subscriptionEventModel.deleteMany({ user_id: userId }).exec(),
      this.userProfileModel.updateOne(
        { user_id: userId },
        { $set: { is_premium: false, premium_expires_at: null, current_plan_slug: 'free' } },
      ).exec(),
      this.redisService.del(`user:premium:${userId}`).catch(() => null),
    ]);
    return { success: true };
  }

  async resetUserOrders(userId: string) {
    return this.paymentOrderService.resetUserOrders(userId);
  }
}
