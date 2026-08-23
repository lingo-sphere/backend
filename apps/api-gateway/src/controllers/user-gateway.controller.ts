import { Body, Controller, Get, Headers, Param, Post, Put } from '@nestjs/common';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import { Public, ResponseMessage, User, IUser } from '@libs/common/src';

@Controller('users')
export class UserGatewayController {
  constructor(private readonly apiGatewayService: ApiGatewayService) {}

  @Public()
  @ResponseMessage('Test Hello World từ User Service qua Gateway')
  @Get('hello')
  async getHelloUser(@Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('user', 'GET', '/users/hello', undefined, headers);
  }

  @ResponseMessage('Lấy thông tin hồ sơ người dùng thành công')
  @Get('profile')
  async getMyProfile(@User() user: IUser, @Headers() headers: any) {
    const customHeaders = {
      ...headers,
      'x-user-email': user?.email,
    };
    return this.apiGatewayService.forwardRequest('user', 'GET', `/users/profile/${user.user_id}`, undefined, customHeaders);
  }

  @ResponseMessage('Lấy thông tin hồ sơ theo ID thành công')
  @Get('profile/:userId')
  async getProfileById(@Param('userId') userId: string, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('user', 'GET', `/users/profile/${userId}`, undefined, headers);
  }

  @ResponseMessage('Cập nhật hồ sơ người dùng thành công')
  @Put('profile')
  async updateMyProfile(@User() user: IUser, @Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('user', 'PUT', `/users/profile/${user.user_id}`, body, headers);
  }

  @ResponseMessage('Lấy cài đặt người dùng thành công')
  @Get('settings')
  async getMySettings(@User() user: IUser, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('user', 'GET', `/users/settings/${user.user_id}`, undefined, headers);
  }

  @ResponseMessage('Cập nhật cài đặt người dùng thành công')
  @Put('settings')
  async updateMySettings(@User() user: IUser, @Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('user', 'PUT', `/users/settings/${user.user_id}`, body, headers);
  }

  @ResponseMessage('Lấy thông tin Gamification thành công')
  @Get('gamification')
  async getMyGamification(@User() user: IUser, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('user', 'GET', `/users/gamification/${user.user_id}`, undefined, headers);
  }

  @ResponseMessage('Cộng điểm XP thành công')
  @Post('gamification/xp')
  async addXp(@User() user: IUser, @Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('user', 'POST', `/users/gamification/${user.user_id}/xp`, body, headers);
  }
}
