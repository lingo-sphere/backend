// Service xử lý khởi tạo đơn hàng thanh toán VietQR, kiểm tra trạng thái và xử lý webhook SePay.

import { BadRequestException, ForbiddenException, forwardRef, Inject, Injectable, Logger, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { OutboxService, RedisService } from '@libs/common/src';
import { DiscoveryClientService } from '@libs/config/src';
import { SubscriptionPlan, SubscriptionPlanModel } from '@apps/user-service/src/schemas/subscription-plan.schema';
import { UserProfile, UserProfileModel } from '@apps/user-service/src/schemas/user-profile.schema';
import { PaymentOrder, PaymentOrderModel, PaymentOrderStatus } from '@apps/user-service/src/schemas/payment-order.schema';
import { CreatePaymentOrderDto, SePayWebhookDto } from '@apps/user-service/src/dto/payment-order.dto';
import { UserSubscriptionService } from '@apps/user-service/src/services/user-subscription.service';
import { UserVoucherService } from '@apps/user-service/src/services/user-voucher.service';

@Injectable()
export class PaymentOrderService {
  private readonly logger = new Logger(PaymentOrderService.name);

  constructor(
    @InjectModel(PaymentOrder.name) private readonly paymentOrderModel: PaymentOrderModel,
    @InjectModel(SubscriptionPlan.name) private readonly planModel: SubscriptionPlanModel,
    @InjectModel(UserProfile.name) private readonly userProfileModel: UserProfileModel,
    @Inject(forwardRef(() => UserSubscriptionService))
    private readonly userSubscriptionService: UserSubscriptionService,
    private readonly voucherService: UserVoucherService,
    private readonly configService: ConfigService,
    private readonly redisService: RedisService,
    private readonly outboxService: OutboxService,
    private readonly discoveryClientService: DiscoveryClientService,
  ) {}

  async createPaymentOrder(userId: string, dto: CreatePaymentOrderDto) {
    const isCourseOrder = dto.order_type === 'COURSE' || (Array.isArray(dto.course_ids) && dto.course_ids.length > 0);
    const billingCycle = dto.billing_cycle || (isCourseOrder ? 'ONCE' : 'YEARLY');
    let price = 0;

    if (isCourseOrder) {
      if (!Array.isArray(dto.course_ids) || dto.course_ids.length === 0) {
        throw new BadRequestException('Danh sách khóa học không hợp lệ');
      }

      for (const cId of dto.course_ids) {
        const courseData = await this.discoveryClientService.callService<{
          _id?: string;
          id?: string;
          title?: string;
          price?: number;
          discount_price?: number;
          is_published?: boolean;
          approval_status?: string;
        }>('course-service', `/courses/${cId}`, { timeout: 4000 });

        if (!courseData) {
          throw new NotFoundException(`Không tìm thấy thông tin khóa học: ${cId}`);
        }

        if (courseData.is_published === false || (courseData.approval_status && courseData.approval_status !== 'PUBLISHED')) {
          throw new BadRequestException(`Khóa học "${courseData.title || cId}" chưa được phát hành hoặc chưa sẵn sàng để bán.`);
        }

        const enrollmentStatus = await this.discoveryClientService.callService<{
          is_enrolled?: boolean;
        }>('course-service', `/courses/${cId}/enrollment-status`, {
          timeout: 4000,
          headers: { 'x-user-id': userId },
        });

        if (enrollmentStatus?.is_enrolled) {
          throw new BadRequestException(`Bạn đã sở hữu khóa học "${courseData.title || cId}" trong tài khoản.`);
        }

        const rawPrice = typeof courseData.price === 'number' ? courseData.price : 0;
        const rawDiscount = typeof courseData.discount_price === 'number' ? courseData.discount_price : 0;
        const cPrice = rawDiscount > 0 && rawDiscount < rawPrice ? rawDiscount : rawPrice;

        price += cPrice;
      }

      if (price <= 0) {
        throw new BadRequestException('Khóa học này miễn phí, bạn có thể đăng ký học trực tiếp.');
      }

      await this.paymentOrderModel.updateMany(
        {
          user_id: userId,
          order_type: 'COURSE',
          status: PaymentOrderStatus.PENDING,
          amount: { $ne: price },
        },
        { $set: { status: PaymentOrderStatus.CANCELLED } },
      );
    } else {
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

    const originalAmount = price;
    let discountAmount = 0;
    let voucherId: string | undefined;
    let voucherCode: string | undefined;

    if (dto.voucher_code && dto.voucher_code.trim()) {
      const validated = await this.voucherService.validateAndApplyVoucher(
        userId,
        dto.voucher_code,
        isCourseOrder ? 'COURSE' : 'SUBSCRIPTION',
        originalAmount,
      );
      discountAmount = validated.discountAmount;
      price = validated.finalAmount;
      voucherId = validated.voucher._id.toString();
      voucherCode = validated.voucher.code;
    }

    const timeSuffix = Date.now().toString(36).toUpperCase().slice(-4);
    const randSuffix = Math.floor(1000 + Math.random() * 9000).toString();
    const orderCode = `LS${timeSuffix}${randSuffix}`;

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

    const existingPendingOrder = await this.paymentOrderModel.findOne({
      user_id: userId,
      order_type: isCourseOrder ? 'COURSE' : 'SUBSCRIPTION',
      amount: price,
      voucher_code: voucherCode || null,
      ...(isCourseOrder
        ? { course_ids: { $size: dto.course_ids.length, $all: dto.course_ids } }
        : { plan_slug: dto.plan_slug || 'premium', billing_cycle: billingCycle }),
      status: PaymentOrderStatus.PENDING,
      expires_at: { $gt: new Date() },
    });

    if (existingPendingOrder) {
      return {
        order_code: existingPendingOrder.order_code,
        amount: existingPendingOrder.amount,
        original_amount: existingPendingOrder.original_amount || existingPendingOrder.amount,
        discount_amount: existingPendingOrder.discount_amount || 0,
        voucher_code: existingPendingOrder.voucher_code,
        billing_cycle: existingPendingOrder.billing_cycle,
        order_type: existingPendingOrder.order_type,
        course_ids: existingPendingOrder.course_ids,
        qr_url: existingPendingOrder.qr_url,
        bank_info: existingPendingOrder.bank_info,
        expires_at: existingPendingOrder.expires_at,
      };
    }

    const cycleSlugMap: Record<string, string> = {
      MONTHLY: 'vip-1-month',
      QUARTERLY: 'vip-3-month',
      YEARLY: 'vip-1-year',
      LIFETIME: 'vip-lifetime',
    };

    const order = await this.paymentOrderModel.create({
      order_code: orderCode,
      user_id: userId,
      plan_slug: isCourseOrder
        ? 'course'
        : dto.plan_slug && dto.plan_slug !== 'premium' && dto.plan_slug !== 'vip'
        ? dto.plan_slug
        : cycleSlugMap[billingCycle] || 'vip-1-month',
      billing_cycle: billingCycle,
      order_type: isCourseOrder ? 'COURSE' : 'SUBSCRIPTION',
      course_ids: dto.course_ids || [],
      amount: price,
      original_amount: originalAmount,
      discount_amount: discountAmount,
      voucher_id: voucherId,
      voucher_code: voucherCode,
      status: PaymentOrderStatus.PENDING,
      qr_url: qrUrl,
      bank_info: bankInfo,
      expires_at: expiresAt,
    });

    await this.redisService.set(`order:pending:${orderCode}`, {
      order_code: orderCode,
      user_id: userId,
      amount: price,
      original_amount: originalAmount,
      discount_amount: discountAmount,
      voucher_code: voucherCode,
      order_type: order.order_type,
      course_ids: order.course_ids,
      billing_cycle: billingCycle,
    }, 900);

    return {
      order_code: order.order_code,
      amount: order.amount,
      original_amount: order.original_amount,
      discount_amount: order.discount_amount,
      voucher_code: order.voucher_code,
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

    if (order.status === PaymentOrderStatus.PENDING || order.status === PaymentOrderStatus.UNDERPAID) {
      if (order.expires_at && order.expires_at.getTime() < Date.now()) {
        order.status = PaymentOrderStatus.EXPIRED;
        await order.save();
      }
    }

    return {
      order_code: order.order_code,
      status: order.status,
      amount: order.amount,
      received_amount: order.received_amount ?? 0,
      remaining_amount:
        order.remaining_amount ??
        (order.status === PaymentOrderStatus.UNDERPAID
          ? Math.max(0, order.amount - (order.received_amount ?? 0))
          : order.amount),
      qr_url: order.qr_url,
      billing_cycle: order.billing_cycle,
      order_type: order.order_type,
      course_ids: order.course_ids,
      paid_at: order.paid_at,
      expires_at: order.expires_at,
    };
  }

  async simulatePaymentOrder(orderCode: string, simulateAmount?: number) {
    if (process.env.NODE_ENV === 'production') {
      throw new ForbiddenException('Mô phỏng thanh toán không được phép trên môi trường production');
    }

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

    const paymentAmount = typeof simulateAmount === 'number' && simulateAmount > 0 ? simulateAmount : order.amount;
    const previousReceived = typeof order.received_amount === 'number' ? order.received_amount : 0;
    const totalReceived = previousReceived + paymentAmount;

    if (totalReceived < order.amount) {
      const remaining = order.amount - totalReceived;
      order.status = PaymentOrderStatus.UNDERPAID;
      order.received_amount = totalReceived;
      order.remaining_amount = remaining;

      const bankCode = this.configService.getOrThrow<string>('sepay.bankCode');
      const accountNumber = this.configService.getOrThrow<string>('sepay.accountNumber');
      const accountName = this.configService.getOrThrow<string>('sepay.accountName');
      order.qr_url = `https://img.vietqr.io/image/${bankCode}-${accountNumber}-compact2.png?amount=${remaining}&addInfo=${order.order_code}&accountName=${encodeURIComponent(accountName)}`;
      await order.save();

      await this.redisService.set(`order:status:${order.order_code}`, 'UNDERPAID', 86400);

      return {
        success: true,
        message: `Mô phỏng thanh toán một phần: Đã nhận ${totalReceived}/${order.amount} VND, còn thiếu ${remaining} VND`,
        order_code: order.order_code,
        status: PaymentOrderStatus.UNDERPAID,
        received_amount: totalReceived,
        remaining_amount: remaining,
        qr_url: order.qr_url,
      };
    }

    order.status = PaymentOrderStatus.PAID;
    order.received_amount = totalReceived;
    order.remaining_amount = 0;
    order.paid_at = new Date();
    order.transaction_id = `TEST_${Date.now()}`;
    await order.save();

    if (order.voucher_id) {
      try {
        await this.voucherService.markVoucherAsUsed(order.voucher_id, order.order_code);
      } catch (voucherErr) {
        const errorMsg = voucherErr instanceof Error ? voucherErr.message : String(voucherErr);
        this.logger.warn(`Không thể đánh dấu voucher ${order.voucher_id} đã sử dụng: ${errorMsg}`);
      }
    }

    if (order.order_type === 'COURSE' || (Array.isArray(order.course_ids) && order.course_ids.length > 0)) {
      const userProfile = await this.userProfileModel.findOne({ user_id: order.user_id });
      await this.outboxService.createEvent('course_queue', 'ORDER_PAID', {
        event: 'ORDER_PAID',
        user_id: order.user_id,
        order_code: order.order_code,
        course_ids: order.course_ids,
        amount: order.amount,
        paid_at: order.paid_at ? order.paid_at.toISOString() : new Date().toISOString(),
      });
      await this.outboxService.createEvent('notification_queue', 'COURSE_PURCHASE_SUCCESS', {
        event: 'COURSE_PURCHASE_SUCCESS',
        user_id: order.user_id,
        email: userProfile?.email,
        full_name: userProfile?.full_name,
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
    if (!authHeader) {
      throw new UnauthorizedException('Thiếu header xác thực SePay');
    }
    const token = authHeader.replace(/^Apikey\s+/i, '').trim();
    if (token !== configuredApiKey && authHeader !== configuredApiKey) {
      throw new UnauthorizedException('API Key xác thực SePay không hợp lệ');
    }

    if (!payload || !payload.content) {
      throw new BadRequestException('Payload Webhook không hợp lệ');
    }

    const content = payload.content.toUpperCase();
    const match = content.match(/LS[A-Z0-9]{4,12}/i);
    if (!match) {
      this.logger.warn(`Webhook nhận được giao dịch không chứa mã đơn: "${payload.content}"`);
      return { success: false, message: 'Giao dịch không chứa mã đơn hàng LingoSphere' };
    }

    const orderCode = match[0].toUpperCase();
    const lockKey = `lock:webhook:sepay:${orderCode}`;
    const acquired = await this.redisService.setNx(lockKey, '1', 15);
    if (!acquired) {
      return { success: true, message: 'Giao dịch đang được xử lý đồng thời', order_code: orderCode };
    }

    const order = await this.paymentOrderModel.findOne({ order_code: orderCode });

    if (!order) {
      this.logger.warn(`Không tìm thấy đơn hàng ${orderCode} trong hệ thống`);
      return { success: false, message: `Không tìm thấy đơn hàng ${orderCode}` };
    }

    if (order.status === PaymentOrderStatus.PAID) {
      return { success: true, message: 'Đơn hàng đã được thanh toán trước đó', order_code: orderCode };
    }

    const currentTransfer = typeof payload.transferAmount === 'number' ? payload.transferAmount : 0;
    const previousReceived = typeof order.received_amount === 'number' ? order.received_amount : 0;
    const totalReceived = previousReceived + currentTransfer;

    if (totalReceived < order.amount) {
      const remaining = order.amount - totalReceived;
      order.status = PaymentOrderStatus.UNDERPAID;
      order.received_amount = totalReceived;
      order.remaining_amount = remaining;

      const bankCode = this.configService.getOrThrow<string>('sepay.bankCode');
      const accountNumber = this.configService.getOrThrow<string>('sepay.accountNumber');
      const accountName = this.configService.getOrThrow<string>('sepay.accountName');
      order.qr_url = `https://img.vietqr.io/image/${bankCode}-${accountNumber}-compact2.png?amount=${remaining}&addInfo=${orderCode}&accountName=${encodeURIComponent(accountName)}`;
      order.raw_payload = payload as unknown as Record<string, unknown>;
      await order.save();

      await this.redisService.set(`order:status:${orderCode}`, 'UNDERPAID', 86400);
      this.logger.warn(`Đơn hàng ${orderCode} thanh toán thiếu: Đã nhận ${totalReceived}/${order.amount} VND, còn thiếu ${remaining} VND`);

      return {
        success: false,
        status: PaymentOrderStatus.UNDERPAID,
        message: `Số tiền thanh toán chưa đủ. Đã nhận ${totalReceived} VND, còn thiếu ${remaining} VND`,
        order_code: orderCode,
        received_amount: totalReceived,
        remaining_amount: remaining,
        qr_url: order.qr_url,
      };
    }

    order.status = PaymentOrderStatus.PAID;
    order.received_amount = totalReceived;
    order.remaining_amount = 0;
    order.paid_at = new Date();
    order.transaction_id = String(payload.id || payload.referenceCode || Date.now());
    order.raw_payload = payload as unknown as Record<string, unknown>;
    await order.save();

    if (order.voucher_id) {
      try {
        await this.voucherService.markVoucherAsUsed(order.voucher_id, order.order_code);
      } catch (voucherErr) {
        const errorMsg = voucherErr instanceof Error ? voucherErr.message : String(voucherErr);
        this.logger.warn(`Không thể đánh dấu voucher ${order.voucher_id} đã sử dụng: ${errorMsg}`);
      }
    }

    if (order.order_type === 'COURSE' || (Array.isArray(order.course_ids) && order.course_ids.length > 0)) {
      const userProfile = await this.userProfileModel.findOne({ user_id: order.user_id });
      await this.outboxService.createEvent('course_queue', 'ORDER_PAID', {
        event: 'ORDER_PAID',
        user_id: order.user_id,
        order_code: order.order_code,
        course_ids: order.course_ids,
        amount: order.amount,
        paid_at: order.paid_at ? order.paid_at.toISOString() : new Date().toISOString(),
      });
      await this.outboxService.createEvent('notification_queue', 'COURSE_PURCHASE_SUCCESS', {
        event: 'COURSE_PURCHASE_SUCCESS',
        user_id: order.user_id,
        email: userProfile?.email,
        full_name: userProfile?.full_name,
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

  async getAllOrders(query: { page?: number; limit?: number; status?: string; search?: string }) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(query.limit) || 20));
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = {};
    if (query.status) {
      filter.status = query.status.toUpperCase();
    }
    if (query.search) {
      filter.$or = [
        { order_code: { $regex: query.search.trim(), $options: 'i' } },
        { user_id: { $regex: query.search.trim(), $options: 'i' } },
      ];
    }

    const [items, total] = await Promise.all([
      this.paymentOrderModel.find(filter).sort({ created_at: -1 }).skip(skip).limit(limit).exec(),
      this.paymentOrderModel.countDocuments(filter).exec(),
    ]);

    return {
      items,
      meta: {
        page,
        limit,
        total,
        total_pages: Math.ceil(total / limit),
      },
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
