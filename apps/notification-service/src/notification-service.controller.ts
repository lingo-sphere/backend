/**
 * @file notification-service.controller.ts
 * @description Controller tiếp nhận và xử lý các tuyến API HTTP cho dịch vụ notification-service
 */

import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { NotificationServiceService } from '@apps/notification-service/src/notification-service.service';
import { CreateNotificationDto } from '@apps/notification-service/src/dto/notification.dto';
import { UpdateUserPreferenceDto } from '@apps/notification-service/src/dto/user-preference.dto';
import { RegisterDeviceDto } from '@apps/notification-service/src/dto/device-registration.dto';
import {
  CreateCampaignDto,
  CreateNotificationTemplateDto,
} from '@apps/notification-service/src/dto/notification-campaign.dto';

@Controller('notifications')
export class NotificationServiceController {
  constructor(
    private readonly notificationServiceService: NotificationServiceService,
  ) {}

  @Get('hello')
  getHello(): string {
    return this.notificationServiceService.getHello();
  }

  @Get('my/:userId')
  async getMyNotifications(
    @Param('userId') userId: string,
    @Query('is_read') isRead?: boolean,
    @Query('category') category?: string,
    @Query('role') role?: string,
  ) {
    return this.notificationServiceService.getUserNotifications(
      userId,
      isRead,
      category,
      role,
    );
  }

  @Post()
  async createNotification(@Body() dto: CreateNotificationDto) {
    return this.notificationServiceService.createNotification(dto);
  }

  @Put(':id/read')
  async markAsRead(
    @Param('id') id: string,
    @Query('userId') userId?: string,
    @Query('role') role?: string,
    @Query('is_read') isRead?: boolean,
  ) {
    const readVal = isRead !== undefined ? String(isRead) === 'true' : true;
    return this.notificationServiceService.markAsRead(
      id,
      userId,
      role,
      readVal,
    );
  }

  @Put('my/:userId/read-all')
  async markAllAsRead(
    @Param('userId') userId: string,
    @Query('role') role?: string,
  ) {
    return this.notificationServiceService.markAllAsRead(userId, role);
  }

  @Delete('my/clear-all/:userId')
  async clearAllNotifications(
    @Param('userId') userId: string,
    @Query('role') role?: string,
  ) {
    return this.notificationServiceService.deleteAllNotifications(userId, role);
  }

  @Put(':id/pin')
  async togglePin(
    @Param('id') id: string,
    @Body() body: { is_pinned: boolean; replace_notification_id?: string },
    @Query('userId') userId?: string,
    @Query('role') role?: string,
  ) {
    return this.notificationServiceService.togglePin(id, body.is_pinned, {
      replaceNotificationId: body.replace_notification_id,
      userId,
      role,
    });
  }

  @Delete(':id')
  async deleteNotification(
    @Param('id') id: string,
    @Query('userId') userId?: string,
    @Query('role') role?: string,
  ) {
    return this.notificationServiceService.deleteNotification(id, userId, role);
  }

  @Get('preferences/my/:userId')
  async getUserPreferences(@Param('userId') userId: string) {
    return this.notificationServiceService.getUserPreferences(userId);
  }

  @Put('preferences/my/:userId')
  async updateUserPreferences(
    @Param('userId') userId: string,
    @Body() dto: UpdateUserPreferenceDto,
  ) {
    return this.notificationServiceService.updateUserPreferences(userId, dto);
  }

  @Post('devices/register/:userId')
  async registerDevice(
    @Param('userId') userId: string,
    @Body() dto: RegisterDeviceDto,
  ) {
    return this.notificationServiceService.registerDevice(userId, dto);
  }

  @Delete('devices/:deviceId/:userId')
  async unregisterDevice(
    @Param('userId') userId: string,
    @Param('deviceId') deviceId: string,
  ) {
    return this.notificationServiceService.unregisterDevice(userId, deviceId);
  }

  @Post('templates')
  async createTemplate(
    @Body() dto: CreateNotificationTemplateDto,
    @Query('adminId') adminId?: string,
  ) {
    return this.notificationServiceService.createTemplate(dto, adminId);
  }

  @Get('templates')
  async getAllTemplates() {
    return this.notificationServiceService.getAllTemplates();
  }

  @Post('campaigns')
  async createCampaign(
    @Body() dto: CreateCampaignDto,
    @Query('adminId') adminId?: string,
  ) {
    return this.notificationServiceService.createCampaign(dto, adminId);
  }

  @Post('cron/run-daily-reminders')
  async triggerDailyReminders(
    @Body()
    body?: {
      user_ids?: string[];
      title?: string;
      content?: string;
      channels?: string[];
    },
  ) {
    return this.notificationServiceService.triggerDailyReminders(
      body?.user_ids,
      body?.title,
      body?.content,
      body?.channels,
    );
  }

  @Get('admin/learners/:userId/reminders')
  async getLearnerReminderTimeline(
    @Param('userId') userId: string,
    @Query('courseId') courseId?: string,
  ) {
    return this.notificationServiceService.getLearnerReminderTimeline(
      userId,
      courseId,
    );
  }

  @Post('admin/users/:userId/reset')
  async resetUserData(@Param('userId') userId: string) {
    return this.notificationServiceService.resetUserData(userId);
  }
}
