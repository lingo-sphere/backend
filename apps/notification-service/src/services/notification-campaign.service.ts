// Service quản lý mẫu thông báo, chiến dịch gửi tin và nhắc nhở học tập hàng ngày.

import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { NotificationCategory } from '@apps/notification-service/src/schemas/notification.schema';
import { NotificationTemplate, NotificationTemplateModel } from '@apps/notification-service/src/schemas/notification-template.schema';
import { NotificationCampaign, NotificationCampaignModel } from '@apps/notification-service/src/schemas/notification-campaign.schema';
import { DeviceRegistration, DeviceRegistrationModel } from '@apps/notification-service/src/schemas/device-registration.schema';
import { CreateCampaignDto, CreateNotificationTemplateDto } from '@apps/notification-service/src/dto/notification-campaign.dto';
import { InAppNotificationService } from '@apps/notification-service/src/services/in-app-notification.service';

@Injectable()
export class NotificationCampaignService {
  private readonly logger = new Logger(NotificationCampaignService.name);

  constructor(
    @InjectModel(NotificationTemplate.name) private readonly templateModel: NotificationTemplateModel,
    @InjectModel(NotificationCampaign.name) private readonly campaignModel: NotificationCampaignModel,
    @InjectModel(DeviceRegistration.name) private readonly deviceModel: DeviceRegistrationModel,
    private readonly inAppNotificationService: InAppNotificationService,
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
    return this.templateModel.find({ is_active: true }).sort({ created_at: -1 }).exec();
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

  async triggerDailyReminders() {
    this.logger.log('Đang gửi thông báo nhắc nhở giữ chuỗi Streak và ôn tập Spaced Repetition...');

    const activeDevices = await this.deviceModel.find({ is_active: true }).distinct('user_id').exec();

    let sentCount = 0;
    for (const userId of activeDevices) {
      await this.inAppNotificationService.createNotification({
        recipient_id: userId,
        notification_type: 'DAILY_STUDY_REMINDER',
        notification_category: NotificationCategory.SYSTEM,
        title: 'Mục tiêu học tiếng Anh hôm nay đang chờ bạn! 🎯',
        title_vi: 'Mục tiêu học tiếng Anh hôm nay đang chờ bạn! 🎯',
        content: 'Dành ra 15 phút luyện tập hôm nay để giữ vững phong độ và không bị gián đoạn chuỗi Streak nhé!',
        content_vi: 'Dành ra 15 phút luyện tập hôm nay để giữ vững phong độ và không bị gián đoạn chuỗi Streak nhé!',
        source_service: 'SYSTEM',
        action_type: 'NAVIGATE',
        action_url: '/dashboard',
        priority: 'MEDIUM',
      });
      sentCount++;
    }

    this.logger.log(`Đã phát thành công ${sentCount} thông báo nhắc học.`);
    return {
      success: true,
      message: `Đã gửi thành công ${sentCount} thông báo nhắc nhở học tập`,
      sent_count: sentCount,
      triggered_at: new Date(),
    };
  }
}
