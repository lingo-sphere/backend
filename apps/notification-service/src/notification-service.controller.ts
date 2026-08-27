import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { NotificationServiceService } from '@apps/notification-service/src/notification-service.service';
import { CreateNotificationDto } from '@apps/notification-service/src/dto/notification.dto';
import { UpdateUserPreferenceDto } from '@apps/notification-service/src/dto/user-preference.dto';
import { RegisterDeviceDto } from '@apps/notification-service/src/dto/device-registration.dto';
import { CreateCampaignDto, CreateNotificationTemplateDto } from '@apps/notification-service/src/dto/notification-campaign.dto';

@Controller('notifications')
export class NotificationServiceController {
  constructor(private readonly notificationServiceService: NotificationServiceService) {}

  @Get('hello')
  getHello(): string {
    return this.notificationServiceService.getHello();
  }

  // =========================================================================
  // 1. IN-APP NOTIFICATIONS
  // =========================================================================

  @Get('my/:userId')
  async getMyNotifications(
    @Param('userId') userId: string,
    @Query('is_read') isRead?: boolean,
    @Query('category') category?: string,
  ) {
    return this.notificationServiceService.getUserNotifications(userId, isRead, category);
  }

  @Post()
  async createNotification(@Body() dto: CreateNotificationDto) {
    return this.notificationServiceService.createNotification(dto);
  }

  @Put(':id/read')
  async markAsRead(@Param('id') id: string, @Query('userId') userId?: string) {
    return this.notificationServiceService.markAsRead(id, userId);
  }

  @Put('my/:userId/read-all')
  async markAllAsRead(@Param('userId') userId: string) {
    return this.notificationServiceService.markAllAsRead(userId);
  }

  // =========================================================================
  // 2. USER PREFERENCES
  // =========================================================================

  @Get('preferences/my/:userId')
  async getUserPreferences(@Param('userId') userId: string) {
    return this.notificationServiceService.getUserPreferences(userId);
  }

  @Put('preferences/my/:userId')
  async updateUserPreferences(@Param('userId') userId: string, @Body() dto: UpdateUserPreferenceDto) {
    return this.notificationServiceService.updateUserPreferences(userId, dto);
  }

  // =========================================================================
  // 3. DEVICE REGISTRATION
  // =========================================================================

  @Post('devices/register/:userId')
  async registerDevice(@Param('userId') userId: string, @Body() dto: RegisterDeviceDto) {
    return this.notificationServiceService.registerDevice(userId, dto);
  }

  @Delete('devices/:deviceId/:userId')
  async unregisterDevice(@Param('userId') userId: string, @Param('deviceId') deviceId: string) {
    return this.notificationServiceService.unregisterDevice(userId, deviceId);
  }

  // =========================================================================
  // 4. TEMPLATES & CAMPAIGNS (ADMIN)
  // =========================================================================

  @Post('templates')
  async createTemplate(@Body() dto: CreateNotificationTemplateDto, @Query('adminId') adminId?: string) {
    return this.notificationServiceService.createTemplate(dto, adminId);
  }

  @Get('templates')
  async getAllTemplates() {
    return this.notificationServiceService.getAllTemplates();
  }

  @Post('campaigns')
  async createCampaign(@Body() dto: CreateCampaignDto, @Query('adminId') adminId?: string) {
    return this.notificationServiceService.createCampaign(dto, adminId);
  }

  // =========================================================================
  // 5. CRON TRIGGER
  // =========================================================================

  @Post('cron/run-daily-reminders')
  async triggerDailyReminders() {
    return this.notificationServiceService.triggerDailyReminders();
  }
}

