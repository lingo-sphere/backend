import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { NotificationServiceService } from '@apps/notification-service/src/notification-service.service';
import { CreateNotificationDto } from '@apps/notification-service/src/dto/notification.dto';
import { UpdateUserPreferenceDto } from '@apps/notification-service/src/dto/user-preference.dto';
import { RegisterDeviceDto } from '@apps/notification-service/src/dto/device-registration.dto';
import { CreateCampaignDto, CreateNotificationTemplateDto } from '@apps/notification-service/src/dto/notification-campaign.dto';
import { ResponseMessage } from '@libs/common/src';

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

  @ResponseMessage('Lấy danh sách thông báo thành công')
  @Get('my/:userId')
  async getMyNotifications(
    @Param('userId') userId: string,
    @Query('is_read') isRead?: boolean,
    @Query('category') category?: string,
  ) {
    return this.notificationServiceService.getUserNotifications(userId, isRead, category);
  }

  @ResponseMessage('Tạo thông báo mới thành công')
  @Post()
  async createNotification(@Body() dto: CreateNotificationDto) {
    return this.notificationServiceService.createNotification(dto);
  }

  @ResponseMessage('Đánh dấu thông báo đã đọc thành công')
  @Put(':id/read')
  async markAsRead(@Param('id') id: string, @Query('userId') userId?: string) {
    return this.notificationServiceService.markAsRead(id, userId);
  }

  @ResponseMessage('Đánh dấu tất cả thông báo đã đọc thành công')
  @Put('my/:userId/read-all')
  async markAllAsRead(@Param('userId') userId: string) {
    return this.notificationServiceService.markAllAsRead(userId);
  }

  // =========================================================================
  // 2. USER PREFERENCES
  // =========================================================================

  @ResponseMessage('Lấy cài đặt thông báo thành công')
  @Get('preferences/my/:userId')
  async getUserPreferences(@Param('userId') userId: string) {
    return this.notificationServiceService.getUserPreferences(userId);
  }

  @ResponseMessage('Cập nhật cài đặt thông báo thành công')
  @Put('preferences/my/:userId')
  async updateUserPreferences(@Param('userId') userId: string, @Body() dto: UpdateUserPreferenceDto) {
    return this.notificationServiceService.updateUserPreferences(userId, dto);
  }

  // =========================================================================
  // 3. DEVICE REGISTRATION
  // =========================================================================

  @ResponseMessage('Đăng ký thiết bị push token thành công')
  @Post('devices/register/:userId')
  async registerDevice(@Param('userId') userId: string, @Body() dto: RegisterDeviceDto) {
    return this.notificationServiceService.registerDevice(userId, dto);
  }

  @ResponseMessage('Hủy đăng ký thiết bị thành công')
  @Delete('devices/:deviceId/:userId')
  async unregisterDevice(@Param('userId') userId: string, @Param('deviceId') deviceId: string) {
    return this.notificationServiceService.unregisterDevice(userId, deviceId);
  }

  // =========================================================================
  // 4. TEMPLATES & CAMPAIGNS (ADMIN)
  // =========================================================================

  @ResponseMessage('Tạo template thông báo thành công')
  @Post('templates')
  async createTemplate(@Body() dto: CreateNotificationTemplateDto, @Query('adminId') adminId?: string) {
    return this.notificationServiceService.createTemplate(dto, adminId);
  }

  @ResponseMessage('Lấy danh sách template thông báo thành công')
  @Get('templates')
  async getAllTemplates() {
    return this.notificationServiceService.getAllTemplates();
  }

  @ResponseMessage('Tạo chiến dịch thông báo thành công')
  @Post('campaigns')
  async createCampaign(@Body() dto: CreateCampaignDto, @Query('adminId') adminId?: string) {
    return this.notificationServiceService.createCampaign(dto, adminId);
  }

  // =========================================================================
  // 5. CRON TRIGGER
  // =========================================================================

  @ResponseMessage('Kích hoạt gửi thông báo nhắc học thành công')
  @Post('cron/run-daily-reminders')
  async triggerDailyReminders() {
    return this.notificationServiceService.triggerDailyReminders();
  }
}

