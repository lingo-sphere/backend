// Facade Service điều phối thông báo trong ứng dụng, chiến dịch gửi tin và tiến trình quét lịch định kỳ.

import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { CreateNotificationDto } from '@apps/notification-service/src/dto/notification.dto';
import { UpdateUserPreferenceDto } from '@apps/notification-service/src/dto/user-preference.dto';
import { RegisterDeviceDto } from '@apps/notification-service/src/dto/device-registration.dto';
import { CreateCampaignDto, CreateNotificationTemplateDto } from '@apps/notification-service/src/dto/notification-campaign.dto';
import { InAppNotificationService } from '@apps/notification-service/src/services/in-app-notification.service';
import { NotificationCampaignService } from '@apps/notification-service/src/services/notification-campaign.service';

@Injectable()
export class NotificationServiceService {
  private readonly logger = new Logger(NotificationServiceService.name);

  constructor(
    private readonly inAppNotificationService: InAppNotificationService,
    private readonly campaignService: NotificationCampaignService,
  ) {}

  getHello(): string {
    return 'Notification Service Running!';
  }

  async createNotification(dto: CreateNotificationDto) {
    return this.inAppNotificationService.createNotification(dto);
  }

  async getUserNotifications(userId: string, isRead?: boolean, category?: string, role?: string) {
    return this.inAppNotificationService.getUserNotifications(userId, isRead, category, role);
  }

  async markAsRead(notificationId: string, userId?: string, role?: string, isRead = true) {
    return this.inAppNotificationService.markAsRead(notificationId, userId, role, isRead);
  }

  async markAllAsRead(userId: string, role?: string) {
    return this.inAppNotificationService.markAllAsRead(userId, role);
  }

  async deleteNotification(notificationId: string) {
    return this.inAppNotificationService.deleteNotification(notificationId);
  }

  async deleteAllNotifications(userId?: string, role?: string) {
    return this.inAppNotificationService.deleteAllNotifications(userId, role);
  }

  async togglePin(notificationId: string, isPinned: boolean) {
    return this.inAppNotificationService.togglePin(notificationId, isPinned);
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

  @Cron('0 8 * * *', { name: 'daily-study-reminders' })
  async handleDailyScheduledCron() {
    this.logger.log('Bắt đầu quét và gửi thông báo nhắc nhở học tập buổi sáng (08:00 AM)...');
    return this.triggerDailyReminders();
  }

  async triggerDailyReminders(userIds?: string[]) {
    return this.campaignService.triggerDailyReminders(userIds);
  }
}
