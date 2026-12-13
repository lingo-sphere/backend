// Controller API Gateway điều hướng yêu cầu cho dịch vụ thông báo.

import {
  ForbiddenException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { IncomingHttpHeaders } from 'http';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import {
  ResponseMessage,
  Roles,
  User,
  IUser,
  UserRole,
} from '@libs/common/src';

@Controller('notifications')
export class NotificationGatewayController {
  constructor(private readonly apiGatewayService: ApiGatewayService) {}

  @ResponseMessage('Lấy danh sách thông báo thành công')
  @Get('my')
  async getMyNotifications(
    @User() user: IUser,
    @Query('is_read') isRead: boolean,
    @Query('category') category: string,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const queryParams = new URLSearchParams();
    if (isRead !== undefined) queryParams.append('is_read', String(isRead));
    if (category) queryParams.append('category', category);
    if (user?.role) queryParams.append('role', String(user.role));
    const queryString = queryParams.toString();

    return this.apiGatewayService.forwardRequest(
      'notification',
      'GET',
      `/notifications/my/${user.user_id}${
        queryString ? '?' + queryString : ''
      }`,
      undefined,
      headers,
    );
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tạo thông báo mới thành công')
  @Post()
  async createNotification(
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'notification',
      'POST',
      '/notifications',
      body,
      headers,
    );
  }

  @ResponseMessage('Đánh dấu thông báo đã đọc thành công')
  @Put(':id/read')
  async markNotificationAsRead(
    @Param('id') id: string,
    @Query('is_read') isReadQuery: boolean,
    @Body() body: { is_read?: boolean },
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const isRead =
      body?.is_read !== undefined
        ? body.is_read
        : isReadQuery !== undefined
        ? isReadQuery
        : true;
    const queryParams = new URLSearchParams();
    if (user?.user_id) queryParams.append('userId', user.user_id);
    if (user?.role) queryParams.append('role', String(user.role));
    queryParams.append('is_read', String(isRead));
    const queryString = queryParams.toString();

    return this.apiGatewayService.forwardRequest(
      'notification',
      'PUT',
      `/notifications/${id}/read${queryString ? '?' + queryString : ''}`,
      undefined,
      headers,
    );
  }

  @ResponseMessage('Đánh dấu tất cả thông báo đã đọc thành công')
  @Put('my/read-all')
  async markAllNotificationsAsRead(
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const roleQuery = user?.role ? `?role=${user.role}` : '';
    return this.apiGatewayService.forwardRequest(
      'notification',
      'PUT',
      `/notifications/my/${user.user_id}/read-all${roleQuery}`,
      undefined,
      headers,
    );
  }

  @ResponseMessage('Dọn dẹp tất cả thông báo thành công')
  @Delete('my/clear-all')
  async clearAllNotifications(
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const roleQuery = user?.role ? `?role=${user.role}` : '';
    return this.apiGatewayService.forwardRequest(
      'notification',
      'DELETE',
      `/notifications/my/clear-all/${user.user_id}${roleQuery}`,
      undefined,
      headers,
    );
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Cập nhật trạng thái ghim thông báo thành công')
  @Put(':id/pin')
  async togglePinNotification(
    @Param('id') id: string,
    @Body() body: { is_pinned: boolean; replace_notification_id?: string },
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const queryParams = new URLSearchParams();
    if (user?.user_id) queryParams.append('userId', user.user_id);
    if (user?.role) queryParams.append('role', String(user.role));
    const queryString = queryParams.toString();

    return this.apiGatewayService.forwardRequest(
      'notification',
      'PUT',
      `/notifications/${id}/pin${queryString ? '?' + queryString : ''}`,
      body,
      headers,
    );
  }

  @ResponseMessage('Xóa thông báo thành công')
  @Delete(':id')
  async deleteNotification(
    @Param('id') id: string,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const roleQuery = user?.role ? `&role=${user.role}` : '';
    const userQuery = user?.user_id
      ? `?userId=${user.user_id}${roleQuery}`
      : '';
    return this.apiGatewayService.forwardRequest(
      'notification',
      'DELETE',
      `/notifications/${id}${userQuery}`,
      undefined,
      headers,
    );
  }

  @ResponseMessage('Lấy cài đặt thông báo của tôi thành công')
  @Get('preferences/my')
  async getMyPreferences(
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'notification',
      'GET',
      `/notifications/preferences/my/${user.user_id}`,
      undefined,
      headers,
    );
  }

  @ResponseMessage('Cập nhật cài đặt thông báo của tôi thành công')
  @Put('preferences/my')
  async updateMyPreferences(
    @User() user: IUser,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    if (
      body.expected_user_id !== undefined &&
      body.expected_user_id !== user.user_id
    ) {
      throw new ForbiddenException('Settings account changed');
    }
    const payload = { ...body };
    delete payload.expected_user_id;
    return this.apiGatewayService.forwardRequest(
      'notification',
      'PUT',
      `/notifications/preferences/my/${user.user_id}`,
      payload,
      headers,
    );
  }

  @ResponseMessage('Đăng ký thiết bị push token thành công')
  @Post('devices/register')
  async registerDevice(
    @User() user: IUser,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    if (
      body.expected_user_id !== undefined &&
      body.expected_user_id !== user.user_id
    )
      throw new ForbiddenException('Push account changed');
    const device = { ...body };
    delete device.expected_user_id;
    return this.apiGatewayService.forwardRequest(
      'notification',
      'POST',
      `/notifications/devices/register/${user.user_id}`,
      device,
      headers,
    );
  }

  @ResponseMessage('Hủy đăng ký thiết bị thành công')
  @Delete('devices/:deviceId')
  async unregisterDevice(
    @Param('deviceId') deviceId: string,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'notification',
      'DELETE',
      `/notifications/devices/${encodeURIComponent(deviceId)}/${user.user_id}`,
      undefined,
      headers,
    );
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Tạo template thông báo thành công')
  @Post('templates')
  async createTemplate(
    @User() user: IUser,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const adminIdQuery = user ? `?adminId=${user.user_id}` : '';
    return this.apiGatewayService.forwardRequest(
      'notification',
      'POST',
      `/notifications/templates${adminIdQuery}`,
      body,
      headers,
    );
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Lấy danh sách template thông báo thành công')
  @Get('templates')
  async getAllTemplates(@Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest(
      'notification',
      'GET',
      '/notifications/templates',
      undefined,
      headers,
    );
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Tạo chiến dịch thông báo thành công')
  @Post('campaigns')
  async createCampaign(
    @User() user: IUser,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const adminIdQuery = user ? `?adminId=${user.user_id}` : '';
    return this.apiGatewayService.forwardRequest(
      'notification',
      'POST',
      `/notifications/campaigns${adminIdQuery}`,
      body,
      headers,
    );
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Kích hoạt gửi thông báo nhắc học thành công')
  @Post('cron/run-daily-reminders')
  async triggerDailyReminders(
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'notification',
      'POST',
      '/notifications/cron/run-daily-reminders',
      body,
      headers,
    );
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Lấy lịch sử nhắc nhở của học viên thành công')
  @Get('admin/learners/:userId/reminders')
  async getLearnerReminders(
    @Param('userId') userId: string,
    @Query('course_id') courseId: string,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const queryStr = courseId
      ? `?course_id=${encodeURIComponent(courseId)}`
      : '';
    return this.apiGatewayService.forwardRequest(
      'notification',
      'GET',
      `/notifications/admin/learners/${userId}/reminders${queryStr}`,
      undefined,
      headers,
    );
  }
}
