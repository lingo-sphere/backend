import { Body, Controller, Get, Param, Post, Put } from '@nestjs/common';
import { NotificationServiceService } from '@apps/notification-service/src/notification-service.service';

@Controller('notifications')
export class NotificationServiceController {
  constructor(private readonly notificationServiceService: NotificationServiceService) {}

  @Get()
  getHello(): string {
    return this.notificationServiceService.getHello();
  }

  @Get('my/:userId')
  async getMyNotifications(@Param('userId') userId: string) {
    return this.notificationServiceService.getUserNotifications(userId);
  }

  @Put(':id/read')
  async markAsRead(@Param('id') id: string) {
    return this.notificationServiceService.markAsRead(id);
  }

  @Put('my/:userId/read-all')
  async markAllAsRead(@Param('userId') userId: string) {
    return this.notificationServiceService.markAllAsRead(userId);
  }
}
