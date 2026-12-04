/**
 * @file auth-service.controller.ts
 * @description Controller tiếp nhận và xử lý các tuyến API HTTP cho dịch vụ auth-service
 */

import { AuthServiceService } from '@apps/auth-service/src/auth-service.service';
import { RbacService } from '@apps/auth-service/src/services/rbac.service';
import { ChangePasswordDto } from '@apps/auth-service/src/dto/change-password.dto';
import { RefreshTokenDto } from '@apps/auth-service/src/dto/refresh-token.dto';
import { RegisterDto } from '@apps/auth-service/src/dto/register.dto';
import { ForgotPasswordDto } from '@apps/auth-service/src/dto/forgot-password.dto';
import { ResetPasswordDto } from '@apps/auth-service/src/dto/reset-password.dto';
import { ResendVerificationOtpDto, VerifyEmailOtpDto, VerifyEmailTokenDto } from '@apps/auth-service/src/dto/verify-email.dto';
import { SocialLoginDto } from '@apps/auth-service/src/dto/social-login.dto';
import { CreatePermissionDto, UpdatePermissionDto } from '@apps/auth-service/src/dto/permission.dto';
import { AssignUserRoleDto, CreateRoleDto, UpdateRoleDto } from '@apps/auth-service/src/dto/role.dto';
import { LocalAuthGuard, Public, User, IUser } from '@libs/common/src';
import { Body, Controller, Delete, Get, Headers, Ip, Param, Post, Query, UseGuards } from '@nestjs/common';

@Controller('auth')
export class AuthServiceController {
  constructor(
    private readonly authServiceService: AuthServiceService,
    private readonly rbacService: RbacService,
  ) {}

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
  @Post('social-login')
  async socialLogin(
    @Body() dto: SocialLoginDto,
    @Ip() ip: string,
    @Headers('user-agent') userAgent: string,
  ) {
    return this.authServiceService.socialLogin(dto, ip, userAgent);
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

  @Delete('account/:userId')
  async deleteAccount(@Param('userId') userId: string) {
    return this.authServiceService.deleteAccount(userId);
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

  @Get('identity/:userId')
  async getIdentity(@Param('userId') userId: string) {
    return this.authServiceService.getIdentity(userId);
  }

  @Get('me/:userId')
  async getMe(@Param('userId') userId: string) {
    return this.authServiceService.getMe(userId);
  }

  @Post('admin/users')
  async createAdminUser(@Body() dto: { email: string; password?: string; full_name: string; role?: string; status?: string }) {
    return this.authServiceService.createAdminUser(dto);
  }

  @Post('admin/users/:userId/update')
  async updateAdminUser(@Param('userId') userId: string, @Body() dto: { email?: string; password?: string; full_name?: string; role?: string; status?: string }) {
    return this.authServiceService.updateAdminUser(userId, dto);
  }

  @Post('permissions')
  async createPermission(@Body() dto: CreatePermissionDto) {
    return this.rbacService.createPermission(dto);
  }

  @Get('permissions')
  async getAllPermissions(@Query() query?: Record<string, unknown>) {
    return this.rbacService.getAllPermissions(query);
  }

  @Get('permissions/:id')
  async getPermissionById(@Param('id') id: string) {
    return this.rbacService.getPermissionById(id);
  }

  @Post('permissions/:id/update')
  async updatePermission(@Param('id') id: string, @Body() dto: UpdatePermissionDto) {
    return this.rbacService.updatePermission(id, dto);
  }

  @Post('permissions/:id/delete')
  async deletePermission(@Param('id') id: string) {
    return this.rbacService.deletePermission(id);
  }

  @Post('roles')
  async createRole(@Body() dto: CreateRoleDto) {
    return this.rbacService.createRole(dto);
  }

  @Get('roles')
  async getAllRoles(@Query() query?: Record<string, unknown>) {
    return this.rbacService.getAllRoles(query);
  }

  @Get('roles/:id')
  async getRoleById(@Param('id') id: string) {
    return this.rbacService.getRoleById(id);
  }

  @Post('roles/:id/update')
  async updateRole(@Param('id') id: string, @Body() dto: UpdateRoleDto) {
    return this.rbacService.updateRole(id, dto);
  }

  @Post('roles/:id/delete')
  async deleteRole(@Param('id') id: string) {
    return this.rbacService.deleteRole(id);
  }

  @Public()
  @Get('roles/:roleIdOrName/permissions')
  async getRolePermissions(@Param('roleIdOrName') roleIdOrName: string) {
    return this.rbacService.getRolePermissions(roleIdOrName);
  }

  @Post('roles/assign/:userId')
  async assignUserRole(@Param('userId') userId: string, @Body() dto: AssignUserRoleDto) {
    return this.rbacService.assignUserRole(userId, dto.role);
  }
}
