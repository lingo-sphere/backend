// Verify VIP checkout protection, durable cart cleanup and handling of transfers to cancelled orders without live services.
require('ts-node').register({ transpileOnly: true, project: 'tsconfig.json' });
require('tsconfig-paths').register();
require('reflect-metadata');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { PaymentOrderService } = require('../apps/user-service/src/services/payment-order.service');
const { CartService } = require('../apps/course-service/src/services/cart.service');
const { CourseEventConsumer } = require('../apps/course-service/src/services/course-event.consumer');
const { UserSubscriptionService } = require('../apps/user-service/src/services/user-subscription.service');

function payments(overrides = {}) {
  const calls = { events: [], requests: [], updates: [], created: [] };
  const orders = {
    updateMany: async (filter, update) => calls.updates.push({ filter, update }),
    findOne: async () => null,
    create: async data => { calls.created.push(data); return data; },
    ...overrides.orders,
  };
  const profiles = { findOne: async () => overrides.profile || null };
  const discovery = { callService: async (name, route, options) => {
    calls.requests.push({ name, route, options });
    if (route.endsWith('/enrollment-status')) return { is_enrolled: false };
    if (route === '/courses/cart/clear') return overrides.cleanupResult ?? null;
    return { _id: 'selected', title: 'Selected course', price: 100, discount_price: 60, is_published: true };
  } };
  const service = new PaymentOrderService(orders, {}, profiles, {}, { getOrThrow: () => 'test-config' }, { set: async () => {}, setNx: async () => true }, { createEvent: async (...event) => calls.events.push(event) }, discovery);
  return { service, calls };
}

test('active VIP cannot create a course payment order even from an old browser session', async () => {
  const { service, calls } = payments({ profile: { is_premium: true, subscription_expires_at: new Date(Date.now() + 60000) } });
  await assert.rejects(service.createPaymentOrder('vip', { order_type: 'COURSE', course_ids: ['selected'] }), /VIP/);
  assert.equal(calls.created.length, 0);
  assert.equal(calls.requests.length, 0);
});

test('an expired VIP can buy only the submitted selection at the server price', async () => {
  const { service, calls } = payments({ profile: { is_premium: true, subscription_expires_at: new Date(0) } });
  const result = await service.createPaymentOrder('learner', { order_type: 'COURSE', course_ids: ['selected'], amount: 1 });
  assert.equal(result.amount, 60);
  assert.deepEqual(calls.created[0].course_ids, ['selected']);
  assert.equal(calls.created.length, 1);
});

test('VIP activation clears the target cart and queues retry while cancelling only unpaid pending course orders', async () => {
  const { service, calls } = payments();
  await service.clearCourseCheckoutForVip('learner', 'subscription', new Date(Date.now() + 60000));
  assert.equal(calls.updates[0].filter.user_id, 'learner');
  assert.equal(calls.updates[0].filter.order_type, 'COURSE');
  assert.equal(calls.updates[0].filter.status, 'PENDING');
  assert.deepEqual(calls.updates[0].filter.$or, [{ received_amount: 0 }, { received_amount: { $exists: false } }]);
  assert.equal(calls.updates[0].update.$set.status, 'CANCELLED');
  assert.equal(calls.events[0][0], 'course_queue');
  assert.equal(calls.events[0][2].event, 'VIP_ACTIVATED');
  assert.equal(calls.requests[0].options.user.user_id, 'learner');
  assert.equal(calls.requests[0].options.method, 'DELETE');
});

test('the actual admin VIP activation flow triggers checkout cleanup after recording premium access', async () => {
  const calls = [];
  const plan = { _id: 'plan', slug: 'vip-1-month', plan_type: 'PREMIUM', tier: 1, price: 100, duration_days: 30 };
  const profiles = {
    findOneAndUpdate: async (_filter, update) => { calls.push(update.$set.is_premium); },
    findOne: async () => ({ user_id: 'learner' }),
  };
  const service = new UserSubscriptionService(
    { findOne: async () => plan },
    { findOne: async () => null, findOneAndUpdate: async () => ({ _id: 'subscription' }) },
    { create: async () => {} }, { create: async () => {} }, profiles, {},
    { clearCourseCheckoutForVip: async (userId, subscriptionId, expiresAt) => { calls.push({ userId, subscriptionId, expiresAt }); } },
    { set: async () => {} }, { createEvent: async () => {} },
  );
  await service.subscribePlan('learner', { plan_slug: 'vip-1-month', billing_cycle: 'MONTHLY', payment_method: 'ADMIN_GRANT', payment_id: 'ADMIN_test' });
  assert.equal(calls[0], true);
  assert.equal(calls[1].userId, 'learner');
  assert.equal(calls[1].subscriptionId, 'subscription');
  assert.ok(calls[1].expiresAt > new Date());
});

test('reading an old VIP cart clears it and adding a new item is rejected', async () => {
  const users = [];
  const cart = new CartService({ findOneAndUpdate: async (filter, update) => { users.push(filter.user_id); return { user_id: filter.user_id, ...update.$set }; } }, {}, { checkVipStatus: async () => true });
  const result = await cart.getCart('vip');
  assert.deepEqual(result.items, []);
  await assert.rejects(cart.addToCart('vip', 'selected'), /VIP/);
  assert.deepEqual(users, ['vip', 'vip']);
});

test('queued VIP cleanup retries failures and ignores expired activation events', async () => {
  let handler, clears = 0;
  const consumer = new CourseEventConsumer({ consume: async (_queue, callback) => { handler = callback; } }, {}, { checkVipStatus: async () => true }, { clearCart: async () => { clears++; if (clears === 1) throw Error('temporary outage'); } }, {});
  await consumer.listenToCourseQueue();
  const event = { event: 'VIP_ACTIVATED', user_id: 'vip', subscription_id: 's', expires_at: new Date(Date.now() + 60000).toISOString() };
  await assert.rejects(handler(event), /temporary outage/);
  await handler(event);
  await handler({ ...event, expires_at: new Date(0).toISOString() });
  assert.equal(clears, 2);
});

test('a late bank transfer for a cancelled order is recorded once for reconciliation without enrolling', async () => {
  const transactions = new Set();
  let received = 0;
  const { service, calls } = payments({ orders: {
    findOne: async () => ({ _id: 'cancelled', order_code: 'LSABCD1234', status: 'CANCELLED', received_amount: received }),
    updateOne: async (filter, update) => {
      const id = filter['reconciliation_transfers.transaction_id'].$ne;
      if (!transactions.has(id)) { transactions.add(id); received += update.$inc.received_amount; }
    },
  } });
  const payload = { id: 123, content: 'LSABCD1234', transferType: 'in', transferAmount: 60 };
  await service.handleSePayWebhook('test-config', payload);
  await service.handleSePayWebhook('test-config', payload);
  assert.equal(received, 60);
  assert.equal(transactions.size, 1);
  assert.equal(calls.events.length, 0);
});
