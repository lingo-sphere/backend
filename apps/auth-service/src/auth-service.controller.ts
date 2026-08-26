import { AuthServiceService } from '@apps/auth-service/src/auth-service.service';
import { ChangePasswordDto } from '@apps/auth-service/src/dto/change-password.dto';
import { RefreshTokenDto } from '@apps/auth-service/src/dto/refresh-token.dto';
import { RegisterDto } from '@apps/auth-service/src/dto/register.dto';
import { ForgotPasswordDto } from '@apps/auth-service/src/dto/forgot-password.dto';
import { ResetPasswordDto } from '@apps/auth-service/src/dto/reset-password.dto';
import { ResendVerificationOtpDto, VerifyEmailOtpDto, VerifyEmailTokenDto } from '@apps/auth-service/src/dto/verify-email.dto';
import { LocalAuthGuard, Public, User, IUser } from '@libs/common/src';
import { Body, Controller, Get, Headers, Ip, Param, Post, UseGuards } from '@nestjs/common';

@Controller('auth')
export class AuthServiceController {
  constructor(private readonly authServiceService: AuthServiceService) {}

  @Public()
  @Post('register')
  async register(@Body() dto: RegisterDto) {
    return this.authServiceService.register(dto);
  }

  @Public()
  @Post('verify-email-otp')
  async verifyEmailOtp(
    @Body() dto: VerifyEmailOtpDto,
    @Ip() ip: string,
    @Headers('user-agent') userAgent: string,
  ) {
    return this.authServiceService.verifyEmailOtp(dto, ip, userAgent);
  }

  @Public()
  @Post('verify-email-token')
  async verifyEmailToken(
    @Body() dto: VerifyEmailTokenDto,
    @Ip() ip: string,
    @Headers('user-agent') userAgent: string,
  ) {
    return this.authServiceService.verifyEmailToken(dto, ip, userAgent);
  }

  @Public()
  @Post('resend-verification-otp')
  async resendVerificationOtp(@Body() dto: ResendVerificationOtpDto) {
    return this.authServiceService.resendVerificationOtp(dto);
  }

  @Public()
  @UseGuards(LocalAuthGuard)
  @Post('login')
  async login(
    @User() user: IUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent: string,
  ) {
    return this.authServiceService.login(user, ip, userAgent);
  }

  @Public()
  @Post('refresh-token')
  async refreshToken(
    @Body() dto: RefreshTokenDto,
    @Ip() ip: string,
  ) {
    return this.authServiceService.refreshToken(dto, ip);
  }

  @Public()
  @Post('forgot-password')
  async forgotPassword(
    @Body() dto: ForgotPasswordDto,
    @Ip() ip: string,
    @Headers('user-agent') userAgent: string,
  ) {
    return this.authServiceService.forgotPassword(dto, ip, userAgent);
  }

  @Public()
  @Post('reset-password')
  async resetPassword(
    @Body() dto: ResetPasswordDto,
    @Ip() ip: string,
    @Headers('user-agent') userAgent: string,
  ) {
    return this.authServiceService.resetPassword(dto, ip, userAgent);
  }

  @Public()
  @Post('logout')
  async logout(
    @Body() dto: RefreshTokenDto,
    @Ip() ip: string,
    @Headers('user-agent') userAgent: string,
  ) {
    return this.authServiceService.logout(dto, ip, userAgent);
  }

  @Post('change-password/:userId')
  async changePassword(
    @Param('userId') userId: string,
    @Body() dto: ChangePasswordDto,
    @Ip() ip: string,
  ) {
    return this.authServiceService.changePassword(userId, dto, ip);
  }

  @Get('me/:userId')
  async getMe(@Param('userId') userId: string) {
    return this.authServiceService.getMe(userId);
  }

  // =========================================================================
  // DYNAMIC RBAC: PERMISSION ENDPOINTS
  // =========================================================================

  @Post('permissions')
  async createPermission(@Body() dto: any) {
    return this.authServiceService.createPermission(dto);
  }

  @Get('permissions')
  async getAllPermissions(@Param('module') module?: string) {
    return this.authServiceService.getAllPermissions(module);
  }

  @Get('permissions/:id')
  async getPermissionById(@Param('id') id: string) {
    return this.authServiceService.getPermissionById(id);
  }

  @Post('permissions/:id/update')
  async updatePermission(@Param('id') id: string, @Body() dto: any) {
    return this.authServiceService.updatePermission(id, dto);
  }

  @Post('permissions/:id/delete')
  async deletePermission(@Param('id') id: string) {
    return this.authServiceService.deletePermission(id);
  }

  // =========================================================================
  // DYNAMIC RBAC: ROLE ENDPOINTS
  // =========================================================================

  @Post('roles')
  async createRole(@Body() dto: any) {
    return this.authServiceService.createRole(dto);
  }

  @Get('roles')
  async getAllRoles() {
    return this.authServiceService.getAllRoles();
  }

  @Get('roles/:id')
  async getRoleById(@Param('id') id: string) {
    return this.authServiceService.getRoleById(id);
  }

  @Post('roles/:id/update')
  async updateRole(@Param('id') id: string, @Body() dto: any) {
    return this.authServiceService.updateRole(id, dto);
  }

  @Post('roles/:id/delete')
  async deleteRole(@Param('id') id: string) {
    return this.authServiceService.deleteRole(id);
  }

  @Get('roles/:roleIdOrName/permissions')
  async getRolePermissions(@Param('roleIdOrName') roleIdOrName: string) {
    return this.authServiceService.getRolePermissions(roleIdOrName);
  }

  @Post('roles/assign/:userId')
  async assignUserRole(@Param('userId') userId: string, @Body('role') role: string) {
    return this.authServiceService.assignUserRole(userId, role);
  }

  @Post('roles/seed-default')
  async seedDefaultRolesAndPermissions() {
    return this.authServiceService.seedDefaultRolesAndPermissions();
  }
}

