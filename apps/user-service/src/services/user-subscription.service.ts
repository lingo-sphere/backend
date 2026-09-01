/**
 * @file user-subscription.service.ts
 * @description Service xử lý thông tin tài khoản, thống kê học tập, thành tích và gói cước
 */

import axios from 'axios';
import { BadRequestException, Injectable, Logger, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { OutboxService, RedisService } from '@libs/common/src';
import { SubscriptionPlan, SubscriptionPlanModel } from '@apps/user-service/src/schemas/subscription-plan.schema';
import { UserSubscription, UserSubscriptionModel } from '@apps/user-service/src/schemas/user-subscription.schema';
import { SubscriptionHistory, SubscriptionHistoryModel } from '@apps/user-service/src/schemas/subscription-history.schema';
import { SubscriptionEvent, SubscriptionEventModel } from '@apps/user-service/src/schemas/subscription-event.schema';
import { UserProfile, UserProfileModel } from '@apps/user-service/src/schemas/user-profile.schema';
import { PaymentOrder, PaymentOrderModel, PaymentOrderStatus } from '@apps/user-service/src/schemas/payment-order.schema';
import { CreateSubscriptionPlanDto } from '@apps/user-service/src/dto/subscription-plan.dto';
import { CancelSubscriptionDto, SubscribePlanDto } from '@apps/user-service/src/dto/user-subscription.dto';
import { CreatePaymentOrderDto, SePayWebhookDto } from '@apps/user-service/src/dto/payment-order.dto';

@Injectable()
export class UserSubscriptionService {
  private readonly logger = new Logger(UserSubscriptionService.name);

  constructor(
    @InjectModel(SubscriptionPlan.name) private readonly planModel: SubscriptionPlanModel,
    @InjectModel(UserSubscription.name) private readonly subscriptionModel: UserSubscriptionModel,
    @InjectModel(SubscriptionHistory.name) private readonly subscriptionHistoryModel: SubscriptionHistoryModel,
    @InjectModel(SubscriptionEvent.name) private readonly subscriptionEventModel: SubscriptionEventModel,
    @InjectModel(UserProfile.name) private readonly userProfileModel: UserProfileModel,
    @InjectModel(PaymentOrder.name) private readonly paymentOrderModel: PaymentOrderModel,
    private readonly configService: ConfigService,
    private readonly redisService: RedisService,
    private readonly outboxService: OutboxService,
  ) {}

  async seedDefaultPlans() {
    const plans = [
      {
        name_en: 'Free',
        name_vi: 'Miễn Phí',
        slug: 'free',
        plan_type: 'FREE',
        tier: 0,
        price_monthly: 0,
        price_yearly: 0,
        ai_evaluation_quota_monthly: 5,
        ai_translation_quota_monthly: 30,
        ai_chat_quota_monthly: 15,
        is_premium: false,
        has_full_toeic_access: false,
        has_full_grammar_access: false,
        is_active: true,
      },
      {
        name_en: 'Premium VIP',
        name_vi: 'Cao Cấp (VIP)',
        slug: 'premium',
        plan_type: 'PREMIUM',
        tier: 1,
        price_monthly: 79000,
        price_yearly: 499000,
        ai_evaluation_unlimited: true,
        ai_translation_unlimited: true,
        ai_chat_unlimited: true,
        is_premium: true,
        has_ai_evaluation: true,
        has_ai_translation: true,
        has_ai_chat: true,
        has_ai_tutor: true,
        has_ai_rag: true,
        has_full_toeic_access: true,
        has_full_grammar_access: true,
        has_priority_support: true,
        has_ad_free: true,
        is_active: true,
        is_featured: true,
      },
    ];

    for (const plan of plans) {
      await this.planModel.findOneAndUpdate(
        { slug: plan.slug },
        { $set: plan },
        { upsert: true, new: true },
      );
    }

    await this.planModel.deleteMany({ slug: { $nin: ['free', 'premium'] } });
    this.logger.log('🌱 Khởi tạo/đồng bộ thành công 2 gói Subscription mặc định (Free, Premium VIP)');
  }

  async createSubscriptionPlan(dto: CreateSubscriptionPlanDto) {
    const {
      name_en,
      name_vi,
      slug,
      plan_type,
      tier,
      price_monthly,
      price_yearly,
      ai_evaluation_quota_monthly,
      ai_evaluation_unlimited,
      ai_translation_quota_monthly,
      ai_translation_unlimited,
      ai_chat_quota_monthly,
      ai_chat_unlimited,
      is_premium,
      has_full_toeic_access,
      has_full_grammar_access,
    } = dto;

    return this.planModel.create({
      name_en,
      name_vi,
      slug,
      plan_type,
      tier: tier !== undefined ? tier : 1,
      price_monthly: price_monthly,
      price_yearly: price_yearly,
      ai_evaluation_quota_monthly: ai_evaluation_quota_monthly !== undefined ? ai_evaluation_quota_monthly : 10,
      ai_evaluation_unlimited: ai_evaluation_unlimited,
      ai_translation_quota_monthly: ai_translation_quota_monthly !== undefined ? ai_translation_quota_monthly : 50,
      ai_translation_unlimited: ai_translation_unlimited,
      ai_chat_quota_monthly: ai_chat_quota_monthly !== undefined ? ai_chat_quota_monthly : 20,
      ai_chat_unlimited: ai_chat_unlimited,
      is_premium: is_premium,
      has_full_toeic_access: has_full_toeic_access,
      has_full_grammar_access: has_full_grammar_access,
      is_active: true,
    });
  }

  async getAllSubscriptionPlans() {
    return this.planModel.find({ is_active: true }).sort({ tier: 1 }).exec();
  }

  async getSubscriptionPlanBySlug(slug: string) {
    const plan = await this.planModel.findOne({ slug });
    if (!plan) throw new NotFoundException(`Không tìm thấy gói dịch vụ ${slug}`);
    return plan;
  }

  async subscribePlan(userId: string, dto: SubscribePlanDto) {
    const { plan_slug, billing_cycle, payment_method, payment_id } = dto;
    let plan = await this.planModel.findOne({ slug: plan_slug.toLowerCase(), is_active: true });
    if (!plan) {
      plan = await this.planModel.findOne({ plan_type: 'PREMIUM', is_active: true });
    }
    if (!plan) {
      plan = await this.planModel.create({
        name_en: 'LingoSphere Premium',
        name_vi: 'LingoSphere Cao Cấp',
        slug: 'premium',
        plan_type: 'PREMIUM',
        tier: 1,
        price_monthly: 79000,
        price_yearly: 499000,
        is_premium: true,
        ai_evaluation_unlimited: true,
        ai_translation_unlimited: true,
        ai_chat_unlimited: true,
        has_full_toeic_access: true,
        has_full_grammar_access: true,
        is_active: true,
      });
    }

    let price = 79000;
    let durationDays = 30;

    if (billing_cycle === 'QUARTERLY') {
      price = 169000;
      durationDays = 90;
    } else if (billing_cycle === 'YEARLY') {
      price = 499000;
      durationDays = 365;
    } else if (billing_cycle === 'LIFETIME') {
      price = 1849000;
      durationDays = 36500;
    } else {
      price = 79000;
      durationDays = 30;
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

    const userProfile = await this.userProfileModel.findOne({ user_id: userId });

    await this.outboxService.createEvent('notification_queue', 'PAYMENT_SUCCESS', {
      event: 'PAYMENT_SUCCESS',
      user_id: userId,
      email: userProfile?.email,
      full_name: userProfile?.full_name || 'Học viên',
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

  async createPaymentOrder(userId: string, dto: CreatePaymentOrderDto) {
    const isCourseOrder = dto.order_type === 'COURSE' || (Array.isArray(dto.course_ids) && dto.course_ids.length > 0);
    const billingCycle = dto.billing_cycle || (isCourseOrder ? 'ONCE' : 'YEARLY');
    let price = typeof dto.amount === 'number' && dto.amount > 0 ? dto.amount : 499000;
    if (!dto.amount) {
      if (billingCycle === 'MONTHLY') price = 79000;
      else if (billingCycle === 'QUARTERLY') price = 169000;
      else if (billingCycle === 'YEARLY') price = 499000;
      else if (billingCycle === 'LIFETIME') price = 1849000;
    }

    const randomSuffix = Math.floor(1000 + Math.random() * 9000).toString();
    const orderCode = `LS${randomSuffix}`;

    const bankName = this.configService.get<string>('sepay.bankName') || '';
    const bankCode = this.configService.get<string>('sepay.bankCode') || '';
    const accountNumber = this.configService.get<string>('sepay.accountNumber') || '';
    const accountName = this.configService.get<string>('sepay.accountName') || '';

    const bankInfo = {
      bank_name: bankName,
      bank_code: bankCode,
      account_number: accountNumber,
      account_name: accountName,
    };

    const qrUrl = `https://img.vietqr.io/image/${bankCode}-${accountNumber}-compact2.png?amount=${price}&addInfo=${orderCode}&accountName=${encodeURIComponent(accountName)}`;
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    const order = await this.paymentOrderModel.create({
      order_code: orderCode,
      user_id: userId,
      plan_slug: dto.plan_slug || (isCourseOrder ? 'course' : 'premium'),
      billing_cycle: billingCycle,
      order_type: isCourseOrder ? 'COURSE' : 'SUBSCRIPTION',
      course_ids: dto.course_ids || [],
      amount: price,
      status: PaymentOrderStatus.PENDING,
      qr_url: qrUrl,
      bank_info: bankInfo,
      expires_at: expiresAt,
    });

    await this.redisService.set(`order:pending:${orderCode}`, {
      order_code: orderCode,
      user_id: userId,
      amount: price,
      order_type: order.order_type,
      course_ids: order.course_ids,
      billing_cycle: billingCycle,
    }, 900);

    return {
      order_code: order.order_code,
      amount: order.amount,
      billing_cycle: order.billing_cycle,
      order_type: order.order_type,
      course_ids: order.course_ids,
      qr_url: order.qr_url,
      bank_info: order.bank_info,
      expires_at: order.expires_at,
    };
  }

  async getPaymentOrderStatus(orderCode: string) {
    const order = await this.paymentOrderModel.findOne({ order_code: orderCode.toUpperCase() });
    if (!order) {
      throw new NotFoundException(`Không tìm thấy đơn hàng ${orderCode}`);
    }

    if (order.status === PaymentOrderStatus.PENDING) {
      if (order.expires_at && order.expires_at.getTime() < Date.now()) {
        order.status = PaymentOrderStatus.EXPIRED;
        await order.save();
      }
    }

    return {
      order_code: order.order_code,
      status: order.status,
      amount: order.amount,
      billing_cycle: order.billing_cycle,
      order_type: order.order_type,
      course_ids: order.course_ids,
      paid_at: order.paid_at,
    };
  }

  async simulatePaymentOrder(orderCode: string) {
    const order = await this.paymentOrderModel.findOne({ order_code: orderCode.toUpperCase() });
    if (!order) {
      throw new NotFoundException(`Không tìm thấy đơn hàng ${orderCode}`);
    }

    if (order.status === PaymentOrderStatus.PAID) {
      return {
        success: true,
        message: 'Đơn hàng đã được thanh toán',
        order_code: order.order_code,
        order_type: order.order_type,
        course_ids: order.course_ids,
      };
    }

    order.status = PaymentOrderStatus.PAID;
    order.paid_at = new Date();
    order.transaction_id = `TEST_${Date.now()}`;
    await order.save();

    if (order.order_type === 'COURSE' || (Array.isArray(order.course_ids) && order.course_ids.length > 0)) {
      const userProfile = await this.userProfileModel.findOne({ user_id: order.user_id });
      await this.outboxService.createEvent('notification_queue', 'COURSE_PURCHASE_SUCCESS', {
        event: 'COURSE_PURCHASE_SUCCESS',
        user_id: order.user_id,
        email: userProfile?.email,
        full_name: userProfile?.full_name || 'Học viên',
        order_code: order.order_code,
        amount: order.amount,
        course_ids: order.course_ids,
        course_names: 'Khóa học LingoSphere',
        app_url: this.configService.get<string>('app.frontendUrl') || 'http://localhost:5174',
      });
    } else {
      await this.subscribePlan(order.user_id, {
        plan_slug: order.plan_slug,
        billing_cycle: order.billing_cycle,
        payment_method: 'TEST_MODE',
        payment_id: order.transaction_id,
      });
    }

    await this.redisService.set(`order:status:${order.order_code}`, 'PAID', 86400);

    return {
      success: true,
      message: 'Mô phỏng thanh toán thành công và đã xác thực đơn hàng',
      order_code: order.order_code,
      order_type: order.order_type,
      course_ids: order.course_ids,
    };
  }

  async handleSePayWebhook(authHeader: string | undefined, payload: SePayWebhookDto) {
    const configuredApiKey = this.configService.get<string>('sepay.apiKey');
    if (authHeader) {
      const token = authHeader.replace(/^Apikey\s+/i, '').trim();
      if (token !== configuredApiKey && authHeader !== configuredApiKey) {
        throw new UnauthorizedException('API Key xác thực SePay không hợp lệ');
      }
    }

    if (!payload || !payload.content) {
      throw new BadRequestException('Payload Webhook không hợp lệ');
    }

    const content = payload.content.toUpperCase();
    const match = content.match(/LS[A-Z0-9]{4,8}/i);
    if (!match) {
      this.logger.warn(`Webhook nhận được giao dịch không chứa mã đơn: "${payload.content}"`);
      return { success: false, message: 'Giao dịch không chứa mã đơn hàng LingoSphere' };
    }

    const orderCode = match[0].toUpperCase();
    const order = await this.paymentOrderModel.findOne({ order_code: orderCode });

    if (!order) {
      this.logger.warn(`Không tìm thấy đơn hàng ${orderCode} trong hệ thống`);
      return { success: false, message: `Không tìm thấy đơn hàng ${orderCode}` };
    }

    if (order.status === PaymentOrderStatus.PAID) {
      return { success: true, message: 'Đơn hàng đã được thanh toán trước đó', order_code: orderCode };
    }

    order.status = PaymentOrderStatus.PAID;
    order.paid_at = new Date();
    order.transaction_id = String(payload.id || payload.referenceCode || Date.now());
    order.raw_payload = payload as unknown as Record<string, unknown>;
    await order.save();

    if (order.order_type === 'COURSE' || (Array.isArray(order.course_ids) && order.course_ids.length > 0)) {
      const userProfile = await this.userProfileModel.findOne({ user_id: order.user_id });
      await this.outboxService.createEvent('notification_queue', 'COURSE_PURCHASE_SUCCESS', {
        event: 'COURSE_PURCHASE_SUCCESS',
        user_id: order.user_id,
        email: userProfile?.email,
        full_name: userProfile?.full_name || 'Học viên',
        order_code: order.order_code,
        amount: order.amount,
        course_ids: order.course_ids,
        course_names: 'Khóa học LingoSphere',
        app_url: this.configService.get<string>('app.frontendUrl') || 'http://localhost:5174',
      });
    } else {
      await this.subscribePlan(order.user_id, {
        plan_slug: order.plan_slug,
        billing_cycle: order.billing_cycle,
        payment_method: 'SEPAY_VIETQR',
        payment_id: String(payload.id || payload.referenceCode || Date.now()),
      });
    }

    await this.redisService.set(`order:status:${orderCode}`, 'PAID', 86400);
    this.logger.log(`🎉 Xác thực thanh toán thành công cho User ${order.user_id} qua SePay Webhook đơn ${orderCode}`);

    return {
      success: true,
      message: 'Xác thực thanh toán thành công',
      order_code: orderCode,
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

    return sub;
  }

  async getSubscriptionHistory(userId: string) {
    return this.subscriptionHistoryModel.find({ user_id: userId }).sort({ created_at: -1 }).exec();
  }
}
