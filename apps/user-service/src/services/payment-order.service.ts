/**
 * @file payment-order.service.ts
 * @description Service xử lý khởi tạo đơn hàng thanh toán VietQR, kiểm tra trạng thái và xử lý webhook SePay
 */

import { BadRequestException, forwardRef, Inject, Injectable, Logger, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { OutboxService, RedisService } from '@libs/common/src';
import { SubscriptionPlan, SubscriptionPlanModel } from '@apps/user-service/src/schemas/subscription-plan.schema';
import { UserProfile, UserProfileModel } from '@apps/user-service/src/schemas/user-profile.schema';
import { PaymentOrder, PaymentOrderModel, PaymentOrderStatus } from '@apps/user-service/src/schemas/payment-order.schema';
import { CreatePaymentOrderDto, SePayWebhookDto } from '@apps/user-service/src/dto/payment-order.dto';
import { UserSubscriptionService } from '@apps/user-service/src/services/user-subscription.service';

@Injectable()
export class PaymentOrderService {
  private readonly logger = new Logger(PaymentOrderService.name);

  constructor(
    @InjectModel(PaymentOrder.name) private readonly paymentOrderModel: PaymentOrderModel,
    @InjectModel(SubscriptionPlan.name) private readonly planModel: SubscriptionPlanModel,
    @InjectModel(UserProfile.name) private readonly userProfileModel: UserProfileModel,
    @Inject(forwardRef(() => UserSubscriptionService))
    private readonly userSubscriptionService: UserSubscriptionService,
    private readonly configService: ConfigService,
    private readonly redisService: RedisService,
    private readonly outboxService: OutboxService,
  ) {}

  async createPaymentOrder(userId: string, dto: CreatePaymentOrderDto) {
    const isCourseOrder = dto.order_type === 'COURSE' || (Array.isArray(dto.course_ids) && dto.course_ids.length > 0);
    const billingCycle = dto.billing_cycle || (isCourseOrder ? 'ONCE' : 'YEARLY');
    let price = typeof dto.amount === 'number' && dto.amount > 0 ? dto.amount : 499000;

    if (!dto.amount) {
      const cycleSlugMap: Record<string, string> = {
        MONTHLY: 'vip-1-month',
        QUARTERLY: 'vip-3-month',
        YEARLY: 'vip-1-year',
        LIFETIME: 'vip-lifetime',
      };
      const targetSlug = cycleSlugMap[billingCycle] || 'vip-1-year';
      const dbPlan = await this.planModel.findOne({ slug: targetSlug });

      if (dbPlan && dbPlan.price > 0) {
        price = dbPlan.price;
      } else {
        if (billingCycle === 'MONTHLY') price = 79000;
        else if (billingCycle === 'QUARTERLY') price = 169000;
        else if (billingCycle === 'YEARLY') price = 499000;
        else if (billingCycle === 'LIFETIME') price = 1849000;
      }
    }

    const randomSuffix = Math.floor(1000 + Math.random() * 9000).toString();
    const orderCode = `LS${randomSuffix}`;

    const bankName = this.configService.getOrThrow<string>('sepay.bankName');
    const bankCode = this.configService.getOrThrow<string>('sepay.bankCode');
    const accountNumber = this.configService.getOrThrow<string>('sepay.accountNumber');
    const accountName = this.configService.getOrThrow<string>('sepay.accountName');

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
        app_url: this.configService.getOrThrow<string>('frontendUrl'),
      });
    } else {
      await this.userSubscriptionService.subscribePlan(order.user_id, {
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
    const configuredApiKey = this.configService.getOrThrow<string>('sepay.apiKey');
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
        app_url: this.configService.getOrThrow<string>('frontendUrl'),
      });
    } else {
      await this.userSubscriptionService.subscribePlan(order.user_id, {
        plan_slug: order.plan_slug,
        billing_cycle: order.billing_cycle,
        payment_method: 'SEPAY_VIETQR',
        payment_id: String(payload.id || payload.referenceCode || Date.now()),
      });
    }

    await this.redisService.set(`order:status:${orderCode}`, 'PAID', 86400);
    this.logger.log(`Xác thực thanh toán thành công cho User ${order.user_id} qua SePay Webhook đơn ${orderCode}`);

    return {
      success: true,
      message: 'Xác thực thanh toán thành công',
      order_code: orderCode,
    };
  }

  async resetUserOrders(userId: string) {
    if (!userId) {
      return { success: false, message: 'Thiếu userId' };
    }
    await this.paymentOrderModel.deleteMany({ user_id: userId }).exec();
    return { success: true };
  }
}
