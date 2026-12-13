jest.mock('@libs/common/src', () => ({ RabbitMQService: class {}, IdempotencyService: class {}, isStaffRole: () => false }));
jest.mock('@apps/notification-service/src/email/email.service', () => ({ EmailService: class {} }));
jest.mock('@apps/notification-service/src/services/in-app-notification.service', () => ({ InAppNotificationService: class {} }));

import { NotificationEventConsumer } from './notification-event.consumer';

async function setup() {
  let deliver: (data: any) => Promise<void>;
  const locks = new Set<string>();
  const idempotency: any = { checkAndLock: jest.fn(async key => {
    if (locks.has(key)) return false;
    locks.add(key); return true;
  }), markSuccess: jest.fn().mockResolvedValue(undefined), unlock: jest.fn(async key => locks.delete(key)) };
  const inApp: any = { createNotification: jest.fn().mockResolvedValue({}) };
  const rabbit: any = { consume: jest.fn(async (_queue, callback) => { deliver = callback; }) };
  const consumer = new NotificationEventConsumer(rabbit, idempotency, {} as any, inApp, {} as any, {} as any);
  await (consumer as any).listenToNotificationQueue();
  return { deliver: deliver!, inApp, idempotency };
}
const event = (extra: any = {}) => ({ event: 'COURSE_GRADE_ADJUSTED', event_id: 'course-grade-adjusted:submission:r1',
  user_id: 'learner', course_id: 'course', session_id: 'session', submission_id: 'submission',
  skill: 'SPEAKING', ai_score: 90, teacher_score: 40, review_revision: 1, ...extra });

describe('course teacher-grade notifications', () => {
  it.each(['SPEAKING', 'WRITING'])('creates a learner notification for %s with both grades and preserved access', async skill => {
    const test = await setup();
    await test.deliver(event({ skill }));
    expect(test.inApp.createNotification).toHaveBeenCalledTimes(1);
    const created = test.inApp.createNotification.mock.calls[0][0];
    expect(created.recipient_id).toBe('learner');
    expect(created.content_vi).toContain('Điểm AI: 90/100');
    expect(created.content_vi).toContain('Điểm giáo viên: 40/100');
    expect(created.content_vi).toContain('chênh lệch 50 điểm');
    expect(created.content_vi).toContain('Các chương đã mở vẫn được giữ');
    expect(created.action_url).toBe('/course/course');
    expect(created.data).toMatchObject({ session_id: 'session', skill, opened_chapters_preserved: true, delta_points: -50 });
  });

  it('deduplicates redelivered events but allows a later review of the same submission', async () => {
    const test = await setup();
    await test.deliver(event());
    await test.deliver(event());
    expect(test.inApp.createNotification).toHaveBeenCalledTimes(1);
    await test.deliver(event({ event_id: 'course-grade-adjusted:submission:r2', review_revision: 2, teacher_score: 60 }));
    expect(test.inApp.createNotification).toHaveBeenCalledTimes(2);
  });

  it('releases the delivery lock after a transient notification failure so the event can be retried', async () => {
    const test = await setup();
    test.inApp.createNotification.mockRejectedValueOnce(new Error('Temporary write failure'));
    await expect(test.deliver(event())).rejects.toThrow('Temporary write failure');
    expect(test.idempotency.unlock).toHaveBeenCalled();
    await test.deliver(event());
    expect(test.inApp.createNotification).toHaveBeenCalledTimes(2);
  });

  it.each([85, 90, 95])('does not alert for a teacher grade %s within or at the five-point boundary', async teacher_score => {
    const test = await setup();
    await test.deliver(event({ teacher_score }));
    expect(test.inApp.createNotification).not.toHaveBeenCalled();
  });

  it('announces upward revisions too and handles an original zero correctly', async () => {
    const test = await setup();
    await test.deliver(event({ ai_score: 0, teacher_score: 70 }));
    expect(test.inApp.createNotification.mock.calls[0][0].data.delta_points).toBe(70);
  });
});
