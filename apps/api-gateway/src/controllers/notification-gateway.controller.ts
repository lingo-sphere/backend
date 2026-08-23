import { Controller, Get, Headers, Param, Put } from '@nestjs/common';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import { ResponseMessage, User, IUser } from '@libs/common/src';

@Controller('notifications')
export class NotificationGatewayController {
  constructor(private readonly apiGatewayService: ApiGatewayService) {}

  @ResponseMessage('Lấy danh sách thông báo thành công')
  @Get('my')
  async getMyNotifications(@User() user: IUser, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('notification', 'GET', `/notifications/my/${user.user_id}`, undefined, headers);
  }

  @ResponseMessage('Đánh dấu thông báo đã đọc thành công')
  @Put(':id/read')
  async markNotificationAsRead(@Param('id') id: string, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('notification', 'PUT', `/notifications/${id}/read`, undefined, headers);
  }

  @ResponseMessage('Đánh dấu tất cả thông báo đã đọc thành công')
  @Put('my/read-all')
  async markAllNotificationsAsRead(@User() user: IUser, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('notification', 'PUT', `/notifications/my/${user.user_id}/read-all`, undefined, headers);
  }
}
