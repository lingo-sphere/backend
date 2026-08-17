import { AuthServiceService } from '@apps/auth-service/src/auth-service.service';
import { ChangePasswordDto } from '@apps/auth-service/src/dto/change-password.dto';
import { RefreshTokenDto } from '@apps/auth-service/src/dto/refresh-token.dto';
import { RegisterDto } from '@apps/auth-service/src/dto/register.dto';
import { LocalAuthGuard, Public, ResponseMessage, User } from '@libs/common/src';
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
    @Headers('dpop') dpopProofJwt?: string,
  ) {
    return this.authServiceService.register(dto, ip, userAgent, dpopProofJwt);
  }

  @Public()
  @UseGuards(LocalAuthGuard)
  @ResponseMessage('Đăng nhập thành công')
  @Post('login')
  async login(
    @User() user: any,
    @Ip() ip: string,
    @Headers('user-agent') userAgent: string,
    @Headers('dpop') dpopProofJwt?: string,
  ) {
    return this.authServiceService.login(user, ip, userAgent, dpopProofJwt);
  }

  @Public()
  @ResponseMessage('Cấp mới Token thành công')
  @Post('refresh')
  async refreshToken(
    @Body() dto: RefreshTokenDto,
    @Headers('dpop') dpopProofJwt?: string,
  ) {
    return this.authServiceService.refreshToken(dto, dpopProofJwt);
  }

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
