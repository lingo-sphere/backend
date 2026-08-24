import { Body, Controller, Get, Headers, Param, Post, Req, Res } from '@nestjs/common';
import { Request, Response } from 'express';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import { Public, ResponseMessage, User, IUser } from '@libs/common/src';

@Controller('auth')
export class AuthGatewayController {
  constructor(private readonly apiGatewayService: ApiGatewayService) {}

  @Public()
  @ResponseMessage('Đăng ký tài khoản thành công')
  @Post('register')
  async register(
    @Body() body: any,
    @Headers() headers: any,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.apiGatewayService.forwardRequest('auth', 'POST', '/auth/register', body, headers);
    if (result && result.refresh_token) {
      res.cookie('refresh_token', result.refresh_token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
    }
    return result;
  }

  @Public()
  @ResponseMessage('Đăng nhập thành công')
  @Post('login')
  async login(
    @Body() body: any,
    @Headers() headers: any,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.apiGatewayService.forwardRequest('auth', 'POST', '/auth/login', body, headers);
    if (result && result.refresh_token) {
      res.cookie('refresh_token', result.refresh_token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
    }
    return result;
  }

  @Public()
  @ResponseMessage('Cấp mới Token thành công')
  @Post('refresh-token')
  async refreshToken(
    @Body() body: any,
    @Req() req: Request,
    @Headers() headers: any,
    @Res({ passthrough: true }) res: Response,
  ) {
    const refreshToken = req.cookies?.refresh_token || body?.refresh_token;
    const result = await this.apiGatewayService.forwardRequest('auth', 'POST', '/auth/refresh-token', { refresh_token: refreshToken }, headers);
    if (result && result.refresh_token) {
      res.cookie('refresh_token', result.refresh_token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
    }
    return result;
  }

  @Public()
  @ResponseMessage('Đăng xuất thành công')
  @Post('logout')
  async logout(
    @Body() body: any,
    @Req() req: Request,
    @Headers() headers: any,
    @Res({ passthrough: true }) res: Response,
  ) {
    const refreshToken = req.cookies?.refresh_token || body?.refresh_token;
    const result = await this.apiGatewayService.forwardRequest('auth', 'POST', '/auth/logout', { refresh_token: refreshToken }, headers);
    res.clearCookie('refresh_token');
    return result;
  }

  @Public()
  @ResponseMessage('Gửi yêu cầu đặt lại mật khẩu thành công')
  @Post('forgot-password')
  async forgotPassword(@Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('auth', 'POST', '/auth/forgot-password', body, headers);
  }

  @Public()
  @ResponseMessage('Đặt lại mật khẩu thành công')
  @Post('reset-password')
  async resetPassword(@Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('auth', 'POST', '/auth/reset-password', body, headers);
  }

  @ResponseMessage('Đổi mật khẩu thành công')
  @Post('change-password/:userId')
  async changePassword(@Param('userId') userId: string, @Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('auth', 'POST', `/auth/change-password/${userId}`, body, headers);
  }

  @ResponseMessage('Lấy thông tin tài khoản thành công')
  @Get('me')
  async getMe(@User() user: IUser, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('auth', 'GET', `/auth/me/${user.user_id}`, undefined, headers);
  }
}
