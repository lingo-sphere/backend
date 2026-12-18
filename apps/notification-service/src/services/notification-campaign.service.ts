// Service quản lý mẫu thông báo, chiến dịch gửi tin và nhắc nhở học tập hàng ngày.

import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { NotificationCategory } from '@apps/notification-service/src/schemas/notification.schema';
import {
  NotificationTemplate,
  NotificationTemplateModel,
} from '@apps/notification-service/src/schemas/notification-template.schema';
import {
  NotificationCampaign,
  NotificationCampaignModel,
} from '@apps/notification-service/src/schemas/notification-campaign.schema';
import {
  DeviceRegistration,
  DeviceRegistrationModel,
} from '@apps/notification-service/src/schemas/device-registration.schema';
import {
  CreateCampaignDto,
  CreateNotificationTemplateDto,
} from '@apps/notification-service/src/dto/notification-campaign.dto';
import { NotificationChannel } from '@apps/notification-service/src/dto/notification.dto';
import { InAppNotificationService } from '@apps/notification-service/src/services/in-app-notification.service';
import { NotificationPreferencePolicy } from '@apps/notification-service/src/services/notification-preference.policy';
import { EmailService } from '@apps/notification-service/src/email/email.service';
import { DiscoveryClientService } from '@libs/config/src';
import { RabbitMQService, isStaffRole } from '@libs/common/src';

interface RemoteLearnerUser {
  user_id: string;
  email?: string;
  full_name?: string;
  role?: string;
  current_streak?: number;
  learning_goal_minutes_per_day?: number;
  status?: string;
}

@Injectable()
export class NotificationCampaignService {
  private readonly logger = new Logger(NotificationCampaignService.name);

  constructor(
    @InjectModel(NotificationTemplate.name)
    private readonly templateModel: NotificationTemplateModel,
    @InjectModel(NotificationCampaign.name)
    private readonly campaignModel: NotificationCampaignModel,
    @InjectModel(DeviceRegistration.name)
    private readonly deviceModel: DeviceRegistrationModel,
    private readonly inAppNotificationService: InAppNotificationService,
    private readonly emailService: EmailService,
    private readonly rabbitMQService: RabbitMQService,
    private readonly discoveryClientService: DiscoveryClientService,
    private readonly preferencePolicy: NotificationPreferencePolicy,
  ) {}

  async createTemplate(dto: CreateNotificationTemplateDto, adminId?: string) {
    const {
      name,
      template_code,
      notification_type,
      notification_category,
      title_template_en,
      title_template_vi,
      content_template_en,
      content_template_vi,
      variables,
      default_channels,
    } = dto;

    return this.templateModel.create({
      name,
      template_code,
      notification_type,
      notification_category,
      title_template_en,
      title_template_vi,
      content_template_en,
      content_template_vi,
      variables,
      default_channels,
      created_by: adminId,
      is_active: true,
    });
  }

  async getAllTemplates() {
    return this.templateModel
      .find({ is_active: true })
      .sort({ created_at: -1 })
      .exec();
  }

  async createCampaign(dto: CreateCampaignDto, adminId?: string) {
    const {
      name,
      description,
      campaign_type,
      notification_category,
      segment_criteria,
      template_id,
      custom_content,
      channels,
    } = dto;

    return this.campaignModel.create({
      name,
      description,
      campaign_type,
      notification_category,
      segment_criteria,
      template_id,
      custom_content,
      channels,
      created_by: adminId,
      status: 'READY',
    });
  }

  async triggerDailyReminders(
    targetUserIds?: string[],
    customTitle?: string,
    customContent?: string,
    channels?: string[],
  ) {
    this.logger.log(
      'Đang gửi thông báo nhắc nhở giữ chuỗi Streak và ôn tập Spaced Repetition...',
    );

    const selectedChannels =
      channels && channels.length > 0 ? channels : ['IN_APP', 'PUSH', 'EMAIL'];
    const enableInApp = selectedChannels.includes('IN_APP');
    const enablePush = selectedChannels.includes('PUSH');
    const enableEmail = selectedChannels.includes('EMAIL');

    let learners: RemoteLearnerUser[] = [];

    try {
      const limitParam = targetUserIds && targetUserIds.length > 0 ? 500 : 200;
      const res = await this.discoveryClientService.callService<{
        result: RemoteLearnerUser[];
      }>('user-service', `/users/admin/users?limit=${limitParam}`, {
        timeout: 4000,
      });
      if (res && Array.isArray(res.result)) {
        learners = res.result;
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Lỗi không xác định';
      this.logger.warn(
        `Không thể kết nối tới user-service để lấy danh sách học viên: ${msg}`,
      );
    }

    const isExcludedStaff = (user: { user_id: string; role?: string }) => {
      return (
        isStaffRole(user.role) ||
        user.user_id.startsWith('adm_') ||
        user.user_id === 'usr_admin_001' ||
        user.user_id === 'usr_teacher_001'
      );
    };

    if (targetUserIds && targetUserIds.length > 0) {
      const targetSet = new Set(targetUserIds);
      learners = learners.filter(
        (l) => targetSet.has(l.user_id) && !isExcludedStaff(l),
      );
      for (const targetId of targetUserIds) {
        if (
          !isExcludedStaff({ user_id: targetId }) &&
          !learners.some((l) => l.user_id === targetId)
        ) {
          learners.push({
            user_id: targetId,
            full_name: 'Học viên',
            learning_goal_minutes_per_day: 15,
            current_streak: 1,
            status: 'ACTIVE',
          });
        }
      }
    } else {
      learners = learners.filter(
        (l) => l.status !== 'BLOCKED' && !isExcludedStaff(l),
      );
    }

    const processedUserIds = new Set<string>();
    let inAppSentCount = 0;
    let pushSentCount = 0;
    let emailSentCount = 0;
    let skippedReminderCount = 0;

    const notifChannels: NotificationChannel[] = [];
    if (enableInApp) notifChannels.push(NotificationChannel.IN_APP);
    if (enablePush) notifChannels.push(NotificationChannel.PUSH);

    for (const learner of learners) {
      if (!learner.user_id) continue;
      processedUserIds.add(learner.user_id);

      const streak =
        learner.current_streak && learner.current_streak > 0
          ? learner.current_streak
          : 1;
      const accountSettings = await this.preferencePolicy.accountSettings(
        learner.user_id,
      );
      if (!accountSettings?.is_reminder_enabled) {
        skippedReminderCount++;
        continue;
      }
      const duration = accountSettings.study_duration_minutes;
      const fullName = learner.full_name || 'Học viên LingoSphere';

      const reminderTitle =
        customTitle && customTitle.trim()
          ? customTitle.trim()
          : 'Mục tiêu học tiếng Anh hôm nay đang chờ bạn! 🎯';
      const reminderContent =
        customContent && customContent.trim()
          ? customContent.trim()
          : `Dành ra ${duration} phút luyện tập hôm nay để giữ vững phong độ và bảo vệ chuỗi ${streak} ngày Streak nhé!`;

      if (enableInApp || enablePush) {
        const delivery = await this.inAppNotificationService.createNotification(
          {
            recipient_id: learner.user_id,
            notification_type: 'DAILY_STUDY_REMINDER',
            notification_category: NotificationCategory.SYSTEM,
            channels: notifChannels,
            title: reminderTitle,
            title_vi: reminderTitle,
            content: reminderContent,
            content_vi: reminderContent,
            source_service: 'SYSTEM',
            action_type: 'NAVIGATE',
            action_url: '/courses',
            priority: 'MEDIUM',
          },
        );
        inAppSentCount += delivery.delivery_summary.in_app_sent;
        pushSentCount += delivery.delivery_summary.push_sent;
      }

      if (enableEmail && learner.email) {
        await this.rabbitMQService.publish('notification_queue', {
          event: 'STUDY_REMINDER',
          user_id: learner.user_id,
          email: learner.email,
          full_name: fullName,
          reminder_time: '20:00',
          duration_minutes: duration,
          streak_days: streak,
          event_id: `daily-reminder:${learner.user_id}:${new Date()
            .toISOString()
            .slice(0, 10)}`,
          skip_in_app: true,
        });
        emailSentCount++;
      }
    }

    if (enableInApp || enablePush) {
      const activeDevices = await this.deviceModel
        .find({ is_active: true })
        .distinct('user_id')
        .exec();
      for (const devUserId of activeDevices) {
        if (processedUserIds.has(devUserId)) continue;
        if (isExcludedStaff({ user_id: devUserId })) continue;
        if (
          targetUserIds &&
          targetUserIds.length > 0 &&
          !targetUserIds.includes(devUserId)
        )
          continue;

        const reminderTitle =
          customTitle && customTitle.trim()
            ? customTitle.trim()
            : 'Mục tiêu học tiếng Anh hôm nay đang chờ bạn! 🎯';
        const reminderContent =
          customContent && customContent.trim()
            ? customContent.trim()
            : 'Dành ra 15 phút luyện tập hôm nay để giữ vững phong độ và không bị gián đoạn chuỗi Streak nhé!';

        const delivery = await this.inAppNotificationService.createNotification(
          {
            recipient_id: devUserId,
            notification_type: 'DAILY_STUDY_REMINDER',
            notification_category: NotificationCategory.SYSTEM,
            channels: notifChannels,
            title: reminderTitle,
            title_vi: reminderTitle,
            content: reminderContent,
            content_vi: reminderContent,
            source_service: 'SYSTEM',
            action_type: 'NAVIGATE',
            action_url: '/courses',
            priority: 'MEDIUM',
          },
        );
        inAppSentCount += delivery.delivery_summary.in_app_sent;
        pushSentCount += delivery.delivery_summary.push_sent;
        processedUserIds.add(devUserId);
      }
    }

    this.logger.log(
      `Đã phát thành công thông báo: Web(${inAppSentCount}), Push(${pushSentCount}), Email(${emailSentCount})`,
    );
    const hasSent = inAppSentCount + pushSentCount + emailSentCount > 0;
    return {
      success: hasSent,
      skipped_reminder_count: skippedReminderCount,
      message: hasSent
        ? `Đã gửi thành công ${[
            enableInApp ? `${inAppSentCount} thông báo web` : null,
            enablePush ? `${pushSentCount} thông báo đẩy điện thoại` : null,
            enableEmail ? `${emailSentCount} email` : null,
          ]
            .filter(Boolean)
            .join(', ')}`
        : skippedReminderCount > 0
        ? 'Không gửi được thông báo: học viên đã tắt nhắc học trong cài đặt.'
        : 'Chưa gửi được thông báo qua các kênh đã chọn. Kiểm tra thiết bị, quyền thông báo và cấu hình nhận tin.',
      sent_count: inAppSentCount,
      push_sent_count: pushSentCount,
      email_sent_count: emailSentCount,
      channels: selectedChannels,
      triggered_at: new Date(),
    };
  }
}
