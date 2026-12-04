// Kiểm tra giá thanh toán và kích hoạt khóa học sau khi đơn hàng được trả đủ.
import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { getModelToken } from '@nestjs/mongoose';
import { OutboxService, RedisService } from '@libs/common/src';
import { DiscoveryClientService } from '@libs/config/src';
import { PaymentOrder, PaymentOrderStatus } from '@apps/user-service/src/schemas/payment-order.schema';
import { SubscriptionPlan } from '@apps/user-service/src/schemas/subscription-plan.schema';
import { UserProfile } from '@apps/user-service/src/schemas/user-profile.schema';
import { UserSubscriptionService } from '@apps/user-service/src/services/user-subscription.service';
import { PaymentOrderService } from '@apps/user-service/src/services/payment-order.service';

describe('PaymentOrderService', () => {
  async function setup() {
    const orders = {
      findOne: jest.fn().mockResolvedValue(null),
      updateMany: jest.fn().mockResolvedValue({ modifiedCount: 0 }),
      create: jest.fn().mockImplementation(async (order: PaymentOrder) => order),
    };
    const plans = { findOne: jest.fn().mockResolvedValue({ price: 99000 }) };
    const profiles = { findOne: jest.fn().mockResolvedValue({ email: 'student@example.test', full_name: 'Student' }) };
    const subscriptions = { subscribePlan: jest.fn().mockResolvedValue({}) };
    const redis = { set: jest.fn().mockResolvedValue(undefined), setNx: jest.fn().mockResolvedValue(true) };
    const outbox = { createEvent: jest.fn().mockResolvedValue(undefined) };
    const discovery = { callService: jest.fn() };
    const module = await Test.createTestingModule({
      providers: [
        PaymentOrderService,
        { provide: getModelToken(PaymentOrder.name), useValue: orders },
        { provide: getModelToken(SubscriptionPlan.name), useValue: plans },
        { provide: getModelToken(UserProfile.name), useValue: profiles },
        { provide: UserSubscriptionService, useValue: subscriptions },
        { provide: RedisService, useValue: redis },
        { provide: OutboxService, useValue: outbox },
        { provide: DiscoveryClientService, useValue: discovery },
        { provide: ConfigService, useValue: new ConfigService({
          sepay: { bankName: 'Test Bank', bankCode: 'TEST', accountNumber: '123456', accountName: 'Test Account', apiKey: 'test-api-key' },
          frontendUrl: 'https://example.test',
        }) },
      ],
    }).compile();
    return { service: module.get(PaymentOrderService), orders, plans, subscriptions, redis, outbox, discovery };
  }

  function pendingOrder() {
    return {
      order_code: 'LSABC12345',
      user_id: 'student-1',
      order_type: 'COURSE',
      course_ids: ['course-1'],
      billing_cycle: 'ONCE',
      amount: 150000,
      received_amount: 0,
      remaining_amount: 150000,
      status: PaymentOrderStatus.PENDING,
      expires_at: new Date(Date.now() + 900000),
      qr_url: 'https://example.test/qr',
      save: jest.fn().mockResolvedValue(undefined),
    };
  }

  it('charges the server course prices and retains direct course discounts', async () => {
    const { service, orders, discovery, redis } = await setup();
    discovery.callService
      .mockResolvedValueOnce({ price: 200000, discount_price: 150000, is_published: true })
      .mockResolvedValueOnce({ is_enrolled: false })
      .mockResolvedValueOnce({ price: 100000, discount_price: 0, is_published: true })
      .mockResolvedValueOnce({ is_enrolled: false });

    const result = await service.createPaymentOrder('student-1', {
      order_type: 'COURSE', course_ids: ['course-1', 'course-2'], billing_cycle: 'ONCE', amount: 1,
    });

    expect(result.amount).toBe(250000);
    expect(new URL(result.qr_url).searchParams.get('amount')).toBe('250000');
    expect(orders.create).toHaveBeenCalledWith(expect.objectContaining({ amount: 250000, course_ids: ['course-1', 'course-2'] }));
    expect(redis.set).toHaveBeenCalledWith(expect.stringMatching(/^order:pending:/), expect.objectContaining({ amount: 250000 }), 900);
  });

  it('charges the subscription price stored on the server', async () => {
    const { service, plans } = await setup();
    const result = await service.createPaymentOrder('student-1', {
      order_type: 'SUBSCRIPTION', plan_slug: 'vip-1-month', billing_cycle: 'MONTHLY', amount: 1,
    });
    expect(plans.findOne).toHaveBeenCalledWith({ slug: 'vip-1-month' });
    expect(result.amount).toBe(99000);
    expect(new URL(result.qr_url).searchParams.get('amount')).toBe('99000');
  });

  it('reuses a pending order only when its amount matches the current server price', async () => {
    const { service, orders, discovery } = await setup();
    const order = pendingOrder();
    orders.findOne.mockResolvedValue(order);
    discovery.callService
      .mockResolvedValueOnce({ price: 200000, discount_price: 150000, is_published: true })
      .mockResolvedValueOnce({ is_enrolled: false });

    const result = await service.createPaymentOrder('student-1', { order_type: 'COURSE', course_ids: ['course-1'] });
    expect(result.order_code).toBe(order.order_code);
    expect(orders.findOne).toHaveBeenCalledWith(expect.objectContaining({ amount: 150000, status: PaymentOrderStatus.PENDING }));
    expect(orders.create).not.toHaveBeenCalled();
  });

  it('keeps a partially paid order pending activation and charges the remaining amount', async () => {
    const { service, orders, outbox } = await setup();
    const order = pendingOrder();
    orders.findOne.mockResolvedValue(order);

    const result = await service.handleSePayWebhook('Apikey test-api-key', {
      content: order.order_code, transferType: 'in', transferAmount: 50000,
    });

    expect(result.status).toBe(PaymentOrderStatus.UNDERPAID);
    expect(order.received_amount).toBe(50000);
    expect(order.remaining_amount).toBe(100000);
    expect(new URL(order.qr_url).searchParams.get('amount')).toBe('100000');
    expect(outbox.createEvent).not.toHaveBeenCalled();
  });

  it('activates paid courses and does not repeat activation on a duplicate webhook', async () => {
    const { service, orders, outbox, redis } = await setup();
    const order = pendingOrder();
    orders.findOne.mockResolvedValue(order);
    const payload = { content: order.order_code, transferType: 'in', transferAmount: order.amount };

    await service.handleSePayWebhook('Apikey test-api-key', payload);
    await service.handleSePayWebhook('Apikey test-api-key', payload);

    expect(order.status).toBe(PaymentOrderStatus.PAID);
    expect(order.remaining_amount).toBe(0);
    expect(outbox.createEvent).toHaveBeenCalledWith('course_queue', 'ORDER_PAID', expect.objectContaining({ course_ids: ['course-1'], amount: 150000 }));
    expect(outbox.createEvent).toHaveBeenCalledTimes(2);
    expect(redis.set).toHaveBeenCalledWith(`order:status:${order.order_code}`, 'PAID', 86400);
  });
});
