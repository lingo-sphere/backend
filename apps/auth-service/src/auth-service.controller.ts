import { AuthServiceService } from '@apps/auth-service/src/auth-service.service';
import { ChangePasswordDto } from '@apps/auth-service/src/dto/change-password.dto';
import { RefreshTokenDto } from '@apps/auth-service/src/dto/refresh-token.dto';
import { RegisterDto } from '@apps/auth-service/src/dto/register.dto';
import { ForgotPasswordDto } from '@apps/auth-service/src/dto/forgot-password.dto';
import { ResetPasswordDto } from '@apps/auth-service/src/dto/reset-password.dto';
import { LocalAuthGuard, Public, ResponseMessage, User, IUser } from '@libs/common/src';
import { Body, Controller, Get, Headers, Ip, Param, Post, UseGuards } from '@nestjs/common';

@Controller('auth')
export class AuthServiceController {
  constructor(private readonly authServiceService: AuthServiceService) {}

  @Public()
  @ResponseMessage('Đăng ký tài khoản thành công')
  @Post('register')
  async register(
    @Body() dto: RegisterDto,
    @Ip() ip: string,
    @Headers('user-agent') userAgent: string,
  ) {
    return this.authServiceService.register(dto, ip, userAgent);
  }

  @Public()
  @UseGuards(LocalAuthGuard)
  @ResponseMessage('Đăng nhập thành công')
  @Post('login')
  async login(
    @User() user: IUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent: string,
  ) {
    return this.authServiceService.login(user, ip, userAgent);
  }

  @Public()
  @ResponseMessage('Cấp mới Token thành công')
  @Post('refresh-token')
  async refreshToken(
    @Body() dto: RefreshTokenDto,
    @Ip() ip: string,
  ) {
    return this.authServiceService.refreshToken(dto, ip);
  }

  @Public()
  @ResponseMessage('Gửi yêu cầu đặt lại mật khẩu thành công')
  @Post('forgot-password')
  async forgotPassword(
    @Body() dto: ForgotPasswordDto,
    @Ip() ip: string,
    @Headers('user-agent') userAgent: string,
  ) {
    return this.authServiceService.forgotPassword(dto, ip, userAgent);
  }

  @Public()
  @ResponseMessage('Đặt lại mật khẩu thành công')
  @Post('reset-password')
  async resetPassword(
    @Body() dto: ResetPasswordDto,
    @Ip() ip: string,
    @Headers('user-agent') userAgent: string,
  ) {
    return this.authServiceService.resetPassword(dto, ip, userAgent);
  }

  @Public()
  @ResponseMessage('Đăng xuất thành công')
  @Post('logout')
  async logout(
    @Body() dto: RefreshTokenDto,
    @Ip() ip: string,
    @Headers('user-agent') userAgent: string,
  ) {
    return this.authServiceService.logout(dto, ip, userAgent);
  }

  @ResponseMessage('Đổi mật khẩu thành công')
  @Post('change-password/:userId')
  async changePassword(
    @Param('userId') userId: string,
    @Body() dto: ChangePasswordDto,
    @Ip() ip: string,
  ) {
    return this.authServiceService.changePassword(userId, dto, ip);
  }

  @ResponseMessage('Lấy thông tin tài khoản thành công')
  @Get('me/:userId')
  async getMe(@Param('userId') userId: string) {
    return this.authServiceService.getMe(userId);
  }
}
