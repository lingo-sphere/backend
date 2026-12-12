// Service điều phối thông báo trong ứng dụng, chiến dịch gửi tin và tiến trình quét lịch định kỳ.

import { Injectable, Logger, Optional } from '@nestjs/common';
import { InjectModel, InjectConnection } from '@nestjs/mongoose';
import { Connection } from 'mongoose';
import { RedisService } from '@libs/common/src';
import { CreateNotificationDto } from '@apps/notification-service/src/dto/notification.dto';
import { UpdateUserPreferenceDto } from '@apps/notification-service/src/dto/user-preference.dto';
import { RegisterDeviceDto } from '@apps/notification-service/src/dto/device-registration.dto';
import {
  CreateCampaignDto,
  CreateNotificationTemplateDto,
} from '@apps/notification-service/src/dto/notification-campaign.dto';
import { InAppNotificationService } from '@apps/notification-service/src/services/in-app-notification.service';
import { NotificationCampaignService } from '@apps/notification-service/src/services/notification-campaign.service';
import {
  NotificationDeliveryLog,
  NotificationDeliveryLogModel,
} from '@apps/notification-service/src/schemas/notification-delivery-log.schema';
import {
  Notification,
  NotificationModel,
} from '@apps/notification-service/src/schemas/notification.schema';

@Injectable()
export class NotificationServiceService {
  private readonly logger = new Logger(NotificationServiceService.name);

  constructor(
    private readonly inAppNotificationService: InAppNotificationService,
    private readonly campaignService: NotificationCampaignService,
    @InjectModel(NotificationDeliveryLog.name)
    private readonly deliveryLogModel: NotificationDeliveryLogModel,
    @InjectModel(Notification.name)
    private readonly notificationModel: NotificationModel,
    @InjectConnection() private readonly connection: Connection,
    @Optional() private readonly redisService?: RedisService,
  ) {}

  getHello(): string {
    return 'Notification Service Running!';
  }

  async createNotification(dto: CreateNotificationDto) {
    return this.inAppNotificationService.createNotification(dto);
  }

  async getUserNotifications(
    userId: string,
    isRead?: boolean,
    category?: string,
    role?: string,
  ) {
    return this.inAppNotificationService.getUserNotifications(
      userId,
      isRead,
      category,
      role,
    );
  }

  async markAsRead(
    notificationId: string,
    userId?: string,
    role?: string,
    isRead = true,
  ) {
    return this.inAppNotificationService.markAsRead(
      notificationId,
      userId,
      role,
      isRead,
    );
  }

  async markAllAsRead(userId: string, role?: string) {
    return this.inAppNotificationService.markAllAsRead(userId, role);
  }

  async deleteNotification(
    notificationId: string,
    userId?: string,
    role?: string,
  ) {
    return this.inAppNotificationService.deleteNotification(
      notificationId,
      userId,
      role,
    );
  }

  async deleteAllNotifications(userId?: string, role?: string) {
    return this.inAppNotificationService.deleteAllNotifications(userId, role);
  }

  async togglePin(
    notificationId: string,
    isPinned: boolean,
    options?: {
      replaceNotificationId?: string;
      userId?: string;
      role?: string;
    },
  ) {
    return this.inAppNotificationService.togglePin(
      notificationId,
      isPinned,
      options,
    );
  }

  async getUserPreferences(userId: string) {
    return this.inAppNotificationService.getUserPreferences(userId);
  }

  async updateUserPreferences(userId: string, dto: UpdateUserPreferenceDto) {
    return this.inAppNotificationService.updateUserPreferences(userId, dto);
  }

  async registerDevice(userId: string, dto: RegisterDeviceDto) {
    return this.inAppNotificationService.registerDevice(userId, dto);
  }

  async unregisterDevice(userId: string, deviceId: string) {
    return this.inAppNotificationService.unregisterDevice(userId, deviceId);
  }

  async createTemplate(dto: CreateNotificationTemplateDto, adminId?: string) {
    return this.campaignService.createTemplate(dto, adminId);
  }

  async getAllTemplates() {
    return this.campaignService.getAllTemplates();
  }

  async createCampaign(dto: CreateCampaignDto, adminId?: string) {
    return this.campaignService.createCampaign(dto, adminId);
  }

  async triggerDailyReminders(
    userIds?: string[],
    title?: string,
    content?: string,
    channels?: string[],
  ) {
    return this.campaignService.triggerDailyReminders(
      userIds,
      title,
      content,
      channels,
    );
  }

  async getLearnerReminderTimeline(userId: string, courseId?: string) {
    const deliveryFilter: any = { user_id: userId };
    const notifFilter: any = {
      recipient_id: userId,
      notification_type: {
        $in: [
          'COURSE_STUDY_REMINDER',
          'COURSE_CHAPTER_UNLOCKED',
          'DAILY_STUDY_REMINDER',
        ],
      },
    };

    if (courseId) {
      deliveryFilter.$or = [
        { course_id: courseId },
        { course_id: { $exists: false } },
      ];
    }

    const [logs, notifs] = await Promise.all([
      this.deliveryLogModel
        .find(deliveryFilter)
        .sort({ sent_at: -1 })
        .limit(100)
        .lean()
        .exec()
        .catch(() => []),
      this.notificationModel
        .find(notifFilter)
        .sort({ created_at: -1 })
        .limit(100)
        .lean()
        .exec()
        .catch(() => []),
    ]);

    const timeline: Array<{
      id: string;
      channel: string;
      event_type: string;
      title: string;
      content: string;
      violation_count?: number;
      status: string;
      sent_at: Date | string;
      course_id?: string;
      recipient_email?: string;
    }> = logs.map((l: any) => ({
      id: l._id?.toString() || `log_${Math.random()}`,
      channel: l.channel || 'EMAIL',
      event_type: l.event_type || 'REMINDER',
      title: l.title || 'Nhắc nhở học tập',
      content: l.content || '',
      violation_count: l.violation_count,
      status: l.status || 'DELIVERED',
      sent_at: l.sent_at || l.created_at,
      course_id: l.course_id,
      recipient_email: l.recipient_email,
    }));

    notifs.forEach((n: any) => {
      const exists = timeline.some(
        (t) =>
          Math.abs(
            new Date(t.sent_at).getTime() - new Date(n.created_at).getTime(),
          ) < 3000 && t.title === (n.title_vi || n.title),
      );
      if (!exists) {
        timeline.push({
          id: n._id?.toString() || `notif_${Math.random()}`,
          channel: 'IN_APP',
          event_type:
            n.data?.reminder_type ||
            (n.notification_type === 'COURSE_CHAPTER_UNLOCKED'
              ? 'CHAPTER_UNLOCKED'
              : 'REMINDER'),
          title: n.title_vi || n.title,
          content: n.content_vi || n.content,
          violation_count: n.data?.violation_count,
          status: 'DELIVERED',
          sent_at: n.created_at,
          course_id: n.data?.course_id,
          recipient_email: undefined,
        });
      }
    });

    timeline.sort(
      (a, b) => new Date(b.sent_at).getTime() - new Date(a.sent_at).getTime(),
    );
    return timeline;
  }

  async resetUserData(userId: string) {
    if (!userId) {
      return { success: false, message: 'Thiếu userId' };
    }

    await Promise.all([
      this.notificationModel.deleteMany({ recipient_id: userId }).exec(),
      this.deliveryLogModel.deleteMany({ user_id: userId }).exec(),
      this.connection
        .collection('user_notification_preferences')
        .deleteMany({ user_id: userId }),
      this.connection
        .collection('device_registrations')
        .deleteMany({ user_id: userId }),
    ]);

    if (this.redisService) {
      try {
        await this.redisService.delByPattern(`*notification*${userId}*`);
      } catch {}
    }

    return {
      success: true,
      message: 'Đã xóa toàn bộ thông báo của học viên thành công',
    };
  }
}
