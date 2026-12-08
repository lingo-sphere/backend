// Kiểm thử cấu hình tài khoản và giao thông báo bằng MongoDB cô lập, không dùng SMTP/Redis thật.
import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { getModelToken } from '@nestjs/mongoose';
import mongoose, { Connection, Schema, Types } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { DiscoveryClientService } from '@libs/config/src';
import { OutboxService, RabbitMQService } from '@libs/common/src';
import { IdempotencyService } from '@libs/common/src/idempotency/idempotency.service';
import { UserProfileService } from '@apps/user-service/src/services/user-profile.service';
import { UserProfileSchema } from '@apps/user-service/src/schemas/user-profile.schema';
import { UserSettingSchema } from '@apps/user-service/src/schemas/user-setting.schema';
import { UserGamificationSchema } from '@apps/user-service/src/schemas/user-gamification.schema';
import { UserNotificationPreferenceSchema } from '@apps/notification-service/src/schemas/user-notification-preference.schema';
import { NotificationSchema } from '@apps/notification-service/src/schemas/notification.schema';
import { DeviceRegistrationSchema } from '@apps/notification-service/src/schemas/device-registration.schema';
import { NotificationDeliveryLogSchema } from '@apps/notification-service/src/schemas/notification-delivery-log.schema';
import { NotificationPreferencePolicy } from '@apps/notification-service/src/services/notification-preference.policy';
import { InAppNotificationService } from '@apps/notification-service/src/services/in-app-notification.service';
import { ExpoPushService } from '@apps/notification-service/src/services/expo-push.service';
import { EmailService } from '@apps/notification-service/src/email/email.service';
import { NotificationChannel } from '@apps/notification-service/src/dto/notification.dto';
import axios from 'axios';
import { studyReminderScheduleKey } from '@libs/common/src/utils/study-reminder-schedule.util';

const smtpSend = jest.fn().mockResolvedValue({ messageId: 'isolated-test' });
jest.mock('nodemailer', () => ({
  createTransport: () => ({
    sendMail: (...args: unknown[]) => smtpSend(...args),
  }),
}));
jest.mock('axios');

describe('Account settings and notification delivery', () => {
  let mongo: MongoMemoryServer;
  let connection: Connection;
  let module: TestingModule;
  let users: UserProfileService;
  let notifications: InAppNotificationService;
  let policy: NotificationPreferencePolicy;
  let email: EmailService;
  const account = new Types.ObjectId().toHexString();
  const other = new Types.ObjectId().toHexString();
  const push = jest.fn().mockResolvedValue({
    successfulTokens: ['isolated-token'],
    unregisteredTokens: [],
  });
  const outbox = jest.fn().mockResolvedValue(undefined);
  const locks = new Set<string>();

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    connection = await mongoose.createConnection(mongo.getUri()).asPromise();
    const schemas: Record<string, Schema> = {
      UserProfile: UserProfileSchema,
      UserSetting: UserSettingSchema,
      UserGamification: UserGamificationSchema,
      UserNotificationPreference: UserNotificationPreferenceSchema,
      Notification: NotificationSchema,
      DeviceRegistration: DeviceRegistrationSchema,
      NotificationDeliveryLog: NotificationDeliveryLogSchema,
    };
    for (const name of [
      'UserBehaviorTracking',
      'UserSubscription',
      'SubscriptionPlan',
      'UserDailyActivity',
      'PaymentOrder',
    ])
      schemas[name] = new Schema({}, { strict: false });
    const discovery = {
      callService: async (
        _service: string,
        path: string,
        options?: { method?: string; body?: Record<string, unknown> },
      ) => {
        const userId = path.split('/').pop()!;
        if (path.startsWith('/users/profile/')) return users.getProfile(userId);
        if (path.startsWith('/notifications/preferences/my/')) {
          if (options?.method === 'PUT')
            return notifications.updateUserPreferences(
              userId,
              options.body || {},
            );
          return notifications.getUserPreferences(userId);
        }
        throw new Error(`Unexpected isolated request: ${path}`);
      },
    };
    module = await Test.createTestingModule({
      providers: [
        UserProfileService,
        NotificationPreferencePolicy,
        InAppNotificationService,
        EmailService,
        { provide: 'ReceiptService', useClass: ExpoPushService },
        ...Object.entries(schemas).map(([name, schema]) => ({
          provide: getModelToken(name),
          useValue: connection.model(name, schema),
        })),
        {
          provide: ConfigService,
          useValue: new ConfigService({
            frontendUrl: 'https://example.invalid',
            mail: {
              host: 'example.invalid',
              port: 2525,
              user: 'test',
              pass: 'test',
              from: 'test@example.invalid',
            },
          }),
        },
        { provide: DiscoveryClientService, useValue: discovery },
        { provide: RabbitMQService, useValue: {} },
        { provide: OutboxService, useValue: { createEvent: outbox } },
        { provide: ExpoPushService, useValue: { sendPushNotifications: push } },
        {
          provide: IdempotencyService,
          useValue: {
            checkAndLock: async (key: string) => {
              if (locks.has(key)) return false;
              locks.add(key);
              return true;
            },
            unlock: async (key: string) => {
              locks.delete(key);
            },
          },
        },
      ],
    }).compile();
    users = module.get(UserProfileService);
    notifications = module.get(InAppNotificationService);
    policy = module.get(NotificationPreferencePolicy);
    email = module.get(EmailService);
  }, 120000);

  beforeEach(async () => {
    jest.useRealTimers();
    await Promise.all(
      Object.values(connection.models).map((model) => model.deleteMany({})),
    );
    locks.clear();
    outbox.mockClear();
    push.mockClear();
    smtpSend.mockClear();
    for (const userId of [account, other]) {
      await connection.model('UserProfile').create({
        user_id: userId,
        email: `${userId}@example.invalid`,
        full_name: 'Settings test',
        learning_goal_minutes_per_day: 20,
      });
      await connection.model('UserGamification').create({ user_id: userId });
      await connection.model('UserSetting').create({
        user_id: userId,
        study_duration_minutes: 60,
        is_reminder_enabled: true,
        reminder_time: '20:00',
        reminder_days: ['T2'],
      });
    }
  });

  afterAll(async () => {
    jest.useRealTimers();
    await module?.close();
    await connection?.close();
    await mongo?.stop();
  });

  it('preserves custom goals and exposes the same authoritative goal to profile/AI consumers', async () => {
    expect((await users.getSettings(account)).study_duration_minutes).toBe(60);
    expect(
      (await users.getProfile(account)).profile.learning_goal_minutes_per_day,
    ).toBe(60);
    await users.updateSettings(account, { study_duration_minutes: 25 });
    expect((await users.getSettings(account)).study_duration_minutes).toBe(25);
    expect(
      (await users.getProfile(account)).profile.learning_goal_minutes_per_day,
    ).toBe(25);
  });

  it('persists audio preferences separately for each account', async () => {
    await users.updateSettings(account, {
      auto_play_audio: false,
      sound_effects_enabled: false,
    });
    expect((await users.getSettings(account)).auto_play_audio).toBe(false);
    expect((await users.getSettings(other)).auto_play_audio).toBe(true);
  });

  it('imports a legacy email opt-out before creating canonical notification preferences', async () => {
    await connection
      .model('UserSetting')
      .updateOne(
        { user_id: account },
        { $set: { is_email_notification_enabled: false } },
      );
    expect(await policy.allows(account, 'EMAIL', 'SYSTEM')).toBe(false);
    await notifications.updateUserPreferences(account, { email_enabled: true });
    expect(
      (await users.getSettings(account)).is_email_notification_enabled,
    ).toBe(true);
  });

  it('preserves an old opt-out when both legacy and canonical records already exist, then permits an explicit opt-in', async () => {
    await connection
      .model('UserSetting')
      .updateOne(
        { user_id: account },
        { $set: { is_email_notification_enabled: false } },
      );
    await connection
      .model('UserNotificationPreference')
      .create({ user_id: account, email_enabled: true });
    expect(await policy.allows(account, 'EMAIL', 'SYSTEM')).toBe(false);
    await notifications.updateUserPreferences(account, { email_enabled: true });
    expect(await policy.allows(account, 'EMAIL', 'SYSTEM')).toBe(true);
  });

  it('rechecks ordinary email preferences at the sender while OTP and payment confirmations remain available', async () => {
    await users.updateSettings(account, {
      is_email_notification_enabled: false,
    });
    expect(
      await email.sendStudyReminderEmail(
        'test@example.invalid',
        'Test',
        '20:00',
        20,
        1,
        undefined,
        account,
      ),
    ).toBe(false);
    expect(
      await email.sendAdminBroadcastEmail({
        userId: account,
        email: 'test@example.invalid',
        fullName: 'Test',
        title: 'Test',
        content: 'Test',
      }),
    ).toBe(false);
    expect(smtpSend).not.toHaveBeenCalled();
    await email.sendOtpEmail('test@example.invalid', 'Test', '123456');
    await email.sendForgotPasswordEmail(
      'test@example.invalid',
      'Test',
      '123456',
    );
    await email.sendPaymentSuccessEmail('test@example.invalid', 'Test');
    await email.sendCoursePurchaseSuccessEmail(
      'test@example.invalid',
      'Test',
      'test',
      'Test course',
      1,
    );
    expect(smtpSend).toHaveBeenCalledTimes(4);
    await users.updateSettings(account, {
      is_email_notification_enabled: true,
    });
    expect(
      await email.sendStudyReminderEmail(
        'test@example.invalid',
        'Test',
        '20:00',
        20,
        1,
        undefined,
        account,
      ),
    ).toBe(true);
  });

  it('suppresses new exam/event deliveries without deleting old history or unrelated notifications', async () => {
    await notifications.createNotification({
      recipient_id: account,
      notification_type: 'EXAM_SCORE_UPDATED',
      notification_category: 'EXAM',
      title: 'Before',
      content: 'Before',
      channels: [NotificationChannel.IN_APP],
    });
    await users.updateSettings(account, { exam_notification_enabled: false });
    const skipped = await notifications.createNotification({
      recipient_id: account,
      notification_type: 'EXAM_SCORE_UPDATED',
      notification_category: 'EXAM',
      title: 'After',
      content: 'After',
    });
    expect(skipped.delivery_summary.in_app_sent).toBe(0);
    expect(
      await email.sendExamScoreUpdatedEmail({
        userId: account,
        email: 'test@example.invalid',
        fullName: 'Test',
        examTitle: 'Exam',
        totalScore: 10,
        listeningScore: 5,
        readingScore: 5,
        attemptId: 'test',
      }),
    ).toBe(false);
    await notifications.createNotification({
      recipient_id: account,
      notification_type: 'SRS_REVIEW_DUE',
      notification_category: 'VOCABULARY',
      title: 'Review',
      content: 'Review',
      channels: [NotificationChannel.IN_APP],
    });
    expect(
      await connection
        .model('Notification')
        .countDocuments({ recipient_id: account }),
    ).toBe(2);
    expect(await policy.allows(account, 'PUSH', 'MARKETING')).toBe(false);
  });

  it('honors push opt-out for a direct recipient and reassigns a device to only one account', async () => {
    await notifications.registerDevice(account, {
      device_id: 'device-test',
      platform: 'ANDROID',
      push_token: 'isolated-token',
      push_provider: 'EXPO',
    });
    await users.updateSettings(account, {
      is_push_notification_enabled: false,
    });
    await notifications.createNotification({
      recipient_id: account,
      notification_type: 'SRS_REVIEW_DUE',
      notification_category: 'VOCABULARY',
      title: 'Review',
      content: 'Review',
    });
    expect(push).not.toHaveBeenCalled();
    await notifications.registerDevice(other, {
      device_id: 'device-test',
      platform: 'ANDROID',
      push_token: 'isolated-token',
      push_provider: 'EXPO',
    });
    expect(
      await connection
        .model('DeviceRegistration')
        .countDocuments({ user_id: account, is_active: true }),
    ).toBe(0);
    expect(
      await connection
        .model('DeviceRegistration')
        .countDocuments({ user_id: other, is_active: true }),
    ).toBe(1);
  });

  it('cancels queued daily reminders when the account disables them', async () => {
    await users.updateSettings(account, { is_reminder_enabled: false });
    expect(
      await policy.allows(account, 'EMAIL', 'SYSTEM', 'DAILY_STUDY_REMINDER'),
    ).toBe(false);
    expect(
      await policy.allows(account, 'PUSH', 'SYSTEM', 'DAILY_STUDY_REMINDER'),
    ).toBe(false);
  });

  it('rejects queued reminders from an old time, weekday or timezone configuration', async () => {
    const settings = await policy.accountSettings(account);
    expect(settings).toBeDefined();
    const key = studyReminderScheduleKey(settings!);
    expect(await policy.isCurrentDailyReminder(account, key)).toBe(true);
    await users.updateSettings(account, {
      reminder_time: '21:30',
      reminder_days: ['T3'],
      reminder_timezone: 'America/Los_Angeles',
    });
    expect(await policy.isCurrentDailyReminder(account, key)).toBe(false);
  });

  it('schedules by the same local date/time zone and emits at most once across repeated cron executions', async () => {
    jest.useFakeTimers({
      doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'clearTimeout'],
    });
    jest.setSystemTime(new Date('2026-12-07T17:30:00Z'));
    await users.updateSettings(account, {
      reminder_time: '00:30',
      reminder_days: ['T3'],
      reminder_timezone: 'Asia/Ho_Chi_Minh',
    });
    await users.updateSettings(other, { is_reminder_enabled: false });
    await users.handleStudyReminderCron();
    await users.handleStudyReminderCron();
    expect(outbox).toHaveBeenCalledTimes(1);
    expect(outbox.mock.calls[0][2]).toMatchObject({
      user_id: account,
      reminder_time: '00:30',
      event_id: `study-reminder:${account}:2026-12-08:00:30`,
    });
  });

  it('stores Expo tickets and disables an unregistered token only after checking its receipt', async () => {
    const service = module.get<ExpoPushService>('ReceiptService');
    await notifications.registerDevice(account, {
      device_id: 'receipt-test',
      platform: 'ANDROID',
      push_token: 'receipt-token',
    });
    jest.mocked(axios.post).mockResolvedValueOnce({
      data: { data: [{ status: 'ok', id: 'ticket-test' }] },
    });
    await service.sendPushNotifications([
      {
        to: 'receipt-token',
        title: 'Test',
        body: 'Test',
        data: { recipient_id: account },
      },
    ]);
    await connection.model('DeviceRegistration').updateOne(
      { device_id: 'receipt-test' },
      {
        $set: {
          'push_receipts.0.created_at': new Date(Date.now() - 16 * 60000),
        },
      },
    );
    jest.mocked(axios.post).mockResolvedValueOnce({
      data: {
        data: {
          'ticket-test': {
            status: 'error',
            details: { error: 'DeviceNotRegistered' },
          },
        },
      },
    });
    await service.checkPendingReceipts();
    const device = await connection
      .model('DeviceRegistration')
      .findOne({ device_id: 'receipt-test' });
    expect(device?.is_token_active).toBe(false);
    expect(device?.push_receipts).toHaveLength(0);
    expect(
      await connection
        .model('NotificationDeliveryLog')
        .countDocuments({ channel: 'PUSH', status: 'FAILED' }),
    ).toBe(1);
    await service.checkPendingReceipts();
    expect(
      await connection
        .model('NotificationDeliveryLog')
        .countDocuments({ channel: 'PUSH', status: 'FAILED' }),
    ).toBe(1);
  });

  it('an old receipt cannot disable a refreshed push token', async () => {
    const service = module.get<ExpoPushService>('ReceiptService');
    await notifications.registerDevice(account, {
      device_id: 'refresh-test',
      platform: 'ANDROID',
      push_token: 'old-token',
    });
    jest.mocked(axios.post).mockResolvedValueOnce({
      data: { data: [{ status: 'ok', id: 'old-ticket' }] },
    });
    await service.sendPushNotifications([
      {
        to: 'old-token',
        title: 'Test',
        body: 'Test',
        data: { recipient_id: account },
      },
    ]);
    await notifications.registerDevice(account, {
      device_id: 'refresh-test',
      platform: 'ANDROID',
      push_token: 'new-token',
    });
    await connection.model('DeviceRegistration').updateOne(
      { device_id: 'refresh-test' },
      {
        $set: {
          'push_receipts.0.created_at': new Date(Date.now() - 16 * 60000),
        },
      },
    );
    jest.mocked(axios.post).mockResolvedValueOnce({
      data: {
        data: {
          'old-ticket': {
            status: 'error',
            details: { error: 'DeviceNotRegistered' },
          },
        },
      },
    });
    await service.checkPendingReceipts();
    const device = await connection
      .model('DeviceRegistration')
      .findOne({ device_id: 'refresh-test' });
    expect(device?.push_token).toBe('new-token');
    expect(device?.is_token_active).toBe(true);
  });

  it('returns merged notification fields from updateSettings and resets notifications_enabled on registerDevice', async () => {
    const updated = await users.updateSettings(account, {
      exam_notification_enabled: false,
      reminder_time: '8:30',
    });
    expect(updated.exam_notification_enabled).toBe(false);
    expect(updated.all_notifications_enabled).toBe(true);
    expect(updated.reminder_time).toBe('08:30');

    await connection.model('DeviceRegistration').create({
      device_id: 'reenable-device',
      user_id: account,
      platform: 'IOS',
      push_token: 'old-disabled-token',
      notifications_enabled: false,
      is_active: false,
    });
    const registered = await notifications.registerDevice(account, {
      device_id: 'reenable-device',
      platform: 'IOS',
      push_token: 'fresh-token',
    });
    expect(registered?.notifications_enabled).toBe(true);
    expect(registered?.is_active).toBe(true);
  });

  it('delivers welcome email when userId is provided and skips when email preference is disabled', async () => {
    await users.updateSettings(account, {
      is_email_notification_enabled: true,
    });
    expect(
      await email.sendWelcomeEmail(
        'welcome@example.invalid',
        'New Learner',
        undefined,
        account,
      ),
    ).toBe(true);

    await users.updateSettings(account, {
      is_email_notification_enabled: false,
    });
    expect(
      await email.sendWelcomeEmail(
        'welcome@example.invalid',
        'New Learner',
        undefined,
        account,
      ),
    ).toBe(false);
  });
});
