// Áp dụng cấu hình nhận thông báo tại thời điểm giao tin và tương thích cài đặt tài khoản cũ.
import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { DiscoveryClientService } from '@libs/config/src';
import {
  UserNotificationPreference,
  UserNotificationPreferenceModel,
} from '@apps/notification-service/src/schemas/user-notification-preference.schema';
import {
  StudyReminderSettings,
  studyReminderScheduleKey,
} from '@libs/common/src/utils/study-reminder-schedule.util';

@Injectable()
export class NotificationPreferencePolicy {
  private readonly logger = new Logger(NotificationPreferencePolicy.name);

  constructor(
    @InjectModel(UserNotificationPreference.name)
    private readonly preferences: UserNotificationPreferenceModel,
    private readonly discovery: DiscoveryClientService,
  ) {}

  async get(userId: string) {
    const current = await this.preferences.findOne({ user_id: userId });
    if (current?.channel_preferences_migrated) return current;
    const snapshot = await this.discovery.callService<{
      settings?: {
        is_email_notification_enabled?: boolean;
        is_push_notification_enabled?: boolean;
      };
    }>('user-service', `/users/profile/${encodeURIComponent(userId)}`, {
      timeout: 5000,
    });
    if (!snapshot)
      throw new ServiceUnavailableException(
        'Cannot resolve notification preferences',
      );
    const channels = {
      email_enabled:
        current?.email_enabled !== false &&
        snapshot.settings?.is_email_notification_enabled !== false,
      push_enabled:
        current?.push_enabled !== false &&
        snapshot.settings?.is_push_notification_enabled !== false,
      channel_preferences_migrated: true,
    };
    if (current) {
      const migrated = await this.preferences.findOneAndUpdate(
        { user_id: userId, channel_preferences_migrated: { $ne: true } },
        { $set: channels },
        { new: true },
      );
      return migrated || this.preferences.findOne({ user_id: userId });
    }
    return this.preferences.findOneAndUpdate(
      { user_id: userId },
      {
        $setOnInsert: {
          user_id: userId,
          ...channels,
        },
      },
      { upsert: true, new: true },
    );
  }

  async accountSettings(userId: string) {
    const snapshot = await this.discovery.callService<{
      settings?: StudyReminderSettings;
    }>('user-service', `/users/profile/${encodeURIComponent(userId)}`, {
      timeout: 5000,
    });
    if (!snapshot)
      throw new ServiceUnavailableException('Cannot resolve reminder settings');
    return snapshot.settings;
  }

  async isCurrentDailyReminder(userId: string, scheduleKey: string) {
    const settings = await this.accountSettings(userId);
    return (
      settings?.is_reminder_enabled === true &&
      studyReminderScheduleKey(settings) === scheduleKey
    );
  }

  async allows(
    userId: string,
    channel: 'EMAIL' | 'PUSH' | 'IN_APP',
    category: string,
    notificationType?: string,
  ): Promise<boolean> {
    const pref = await this.get(userId);
    if (!pref)
      throw new ServiceUnavailableException(
        'Cannot resolve notification preferences',
      );
    const reminderEnabled =
      notificationType !== 'DAILY_STUDY_REMINDER' ||
      (await this.accountSettings(userId))?.is_reminder_enabled === true;
    const allowed =
      reminderEnabled &&
      pref?.all_notifications_enabled !== false &&
      pref?.category_settings?.[category] !== false &&
      (channel !== 'EMAIL' || pref?.email_enabled !== false) &&
      (channel !== 'PUSH' || pref?.push_enabled !== false);
    if (!allowed)
      this.logger.log(
        `Skipped ${channel} for user ${userId}: preference disabled (${category})`,
      );
    return allowed;
  }
}
