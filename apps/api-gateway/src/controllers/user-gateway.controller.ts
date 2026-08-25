import { Body, Controller, Delete, Get, Headers, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { IncomingHttpHeaders } from 'http';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import { Public, ResponseMessage, Roles, User, UserRole, IUser } from '@libs/common/src';

@Controller('users')
export class UserGatewayController {
  constructor(private readonly apiGatewayService: ApiGatewayService) {}

  @Public()
  @ResponseMessage('Test Hello World từ User Service qua Gateway')
  @Get('hello')
  async getHelloUser(@Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('user', 'GET', '/users/hello', undefined, headers);
  }

  // =========================================================================
  // 1. PROFILE & SETTINGS
  // =========================================================================

  @ResponseMessage('Lấy thông tin hồ sơ người dùng thành công')
  @Get('profile')
  async getMyProfile(@User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const customHeaders = {
      ...headers,
      'x-user-email': user?.email,
    };
    return this.apiGatewayService.forwardRequest('user', 'GET', `/users/profile/${user.user_id}`, undefined, customHeaders);
  }

  @ResponseMessage('Lấy thông tin hồ sơ theo ID thành công')
  @Get('profile/:userId')
  async getProfileById(@Param('userId') userId: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('user', 'GET', `/users/profile/${userId}`, undefined, headers);
  }

  @ResponseMessage('Cập nhật hồ sơ người dùng thành công')
  @Put('profile')
  async updateMyProfile(@User() user: IUser, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('user', 'PUT', `/users/profile/${user.user_id}`, body, headers);
  }

  @ResponseMessage('Lấy cài đặt người dùng thành công')
  @Get('settings')
  async getMySettings(@User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('user', 'GET', `/users/settings/${user.user_id}`, undefined, headers);
  }

  @ResponseMessage('Cập nhật cài đặt người dùng thành công')
  @Put('settings')
  async updateMySettings(@User() user: IUser, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('user', 'PUT', `/users/settings/${user.user_id}`, body, headers);
  }

  // =========================================================================
  // 2. GAMIFICATION (XP, LEADERBOARD, STREAKS)
  // =========================================================================

  @ResponseMessage('Lấy thông tin Gamification thành công')
  @Get('gamification')
  async getMyGamification(@User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('user', 'GET', `/users/gamification/${user.user_id}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Cộng điểm XP thành công')
  @Post('gamification/xp')
  async addXp(@User() user: IUser, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('user', 'POST', `/users/gamification/${user.user_id}/xp`, body, headers);
  }

  @Public()
  @ResponseMessage('Lấy bảng xếp hạng Leaderboard thành công')
  @Get('gamification/leaderboard')
  async getLeaderboard(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('user', 'GET', `/users/gamification/leaderboard/top${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @ResponseMessage('Lấy lịch sử biến động XP thành công')
  @Get('gamification/xp-logs')
  async getMyXpLogs(@Query() query: Record<string, string>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('user', 'GET', `/users/gamification/${user.user_id}/xp-logs${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @ResponseMessage('Kích hoạt Streak Freeze thành công')
  @Post('gamification/streak/freeze')
  async useStreakFreeze(@User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('user', 'POST', `/users/gamification/${user.user_id}/streak/freeze`, undefined, headers);
  }

  // =========================================================================
  // 3. DAILY ACTIVITIES & DAILY GOALS
  // =========================================================================

  @ResponseMessage('Lấy lịch sử hoạt động học tập theo ngày thành công')
  @Get('gamification/daily-activities')
  async getMyDailyActivities(@Query() query: Record<string, string>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('user', 'GET', `/users/gamification/${user.user_id}/daily-activities${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @ResponseMessage('Thiết lập mục tiêu ngày thành công')
  @Post('gamification/daily-goals')
  async setMyDailyGoal(@User() user: IUser, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('user', 'POST', `/users/gamification/${user.user_id}/daily-goals`, body, headers);
  }

  @ResponseMessage('Lấy danh sách mục tiêu ngày thành công')
  @Get('gamification/daily-goals')
  async getMyDailyGoals(@Query() query: Record<string, string>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('user', 'GET', `/users/gamification/${user.user_id}/daily-goals${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  // =========================================================================
  // 4. ACHIEVEMENTS & BADGES
  // =========================================================================

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Tạo danh hiệu thành tựu thành công')
  @Post('achievements')
  async createAchievement(@Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('user', 'POST', '/users/achievements', body, headers);
  }

  @ResponseMessage('Lấy danh sách danh hiệu của tôi thành công')
  @Get('achievements')
  async getMyAchievements(@User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('user', 'GET', `/users/achievements?userId=${user.user_id}`, undefined, headers);
  }

  @ResponseMessage('Nhận thưởng danh hiệu thành công')
  @Post('achievements/:id/claim')
  async claimAchievementReward(@Param('id') achievementId: string, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('user', 'POST', `/users/achievements/${user.user_id}/claim/${achievementId}`, undefined, headers);
  }

  // =========================================================================
  // 5. SUBSCRIPTIONS & BILLING (AI QUOTAS)
  // =========================================================================

  @Public()
  @ResponseMessage('Lấy danh sách gói dịch vụ Subscription thành công')
  @Get('subscriptions/plans')
  async getAllSubscriptionPlans(@Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('user', 'GET', '/users/subscriptions/plans', undefined, headers);
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Tạo gói dịch vụ Subscription thành công')
  @Post('subscriptions/plans')
  async createSubscriptionPlan(@Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('user', 'POST', '/users/subscriptions/plans', body, headers);
  }

  @ResponseMessage('Đăng ký gói dịch vụ thành công')
  @Post('subscriptions/subscribe')
  async subscribePlan(@User() user: IUser, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('user', 'POST', `/users/subscriptions/${user.user_id}/subscribe`, body, headers);
  }

  @ResponseMessage('Lấy gói đăng ký hiện tại của tôi thành công')
  @Get('subscriptions/my')
  async getMySubscription(@User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('user', 'GET', `/users/subscriptions/${user.user_id}/my`, undefined, headers);
  }

  @ResponseMessage('Hủy gói đăng ký thành công')
  @Post('subscriptions/cancel')
  async cancelMySubscription(@User() user: IUser, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('user', 'POST', `/users/subscriptions/${user.user_id}/cancel`, body, headers);
  }

  @ResponseMessage('Lấy lịch sử đăng ký gói thành công')
  @Get('subscriptions/history')
  async getMySubscriptionHistory(@User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('user', 'GET', `/users/subscriptions/${user.user_id}/history`, undefined, headers);
  }

  // =========================================================================
  // 6. USER NOTES (CROSS-SERVICE)
  // =========================================================================

  @ResponseMessage('Tạo ghi chú cá nhân thành công')
  @Post('notes')
  async createMyNote(@User() user: IUser, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('user', 'POST', `/users/notes/${user.user_id}`, body, headers);
  }

  @ResponseMessage('Lấy danh sách ghi chú thành công')
  @Get('notes')
  async getMyNotes(@Query() query: Record<string, string>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('user', 'GET', `/users/notes/${user.user_id}${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @ResponseMessage('Cập nhật ghi chú thành công')
  @Put('notes/:id')
  async updateMyNote(@Param('id') noteId: string, @User() user: IUser, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('user', 'PUT', `/users/notes/${user.user_id}/${noteId}`, body, headers);
  }

  @ResponseMessage('Xóa ghi chú thành công')
  @Delete('notes/:id')
  async deleteMyNote(@Param('id') noteId: string, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('user', 'DELETE', `/users/notes/${user.user_id}/${noteId}`, undefined, headers);
  }

  // =========================================================================
  // 7. BEHAVIOR TRACKING (ANALYTICS)
  // =========================================================================

  @ResponseMessage('Ghi nhận sự kiện hành vi thành công')
  @Post('behavior/track')
  async trackBehavior(@User() user: IUser, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('user', 'POST', `/users/behavior/track/${user.user_id}`, body, headers);
  }

  // =========================================================================
  // 8. ADMIN MANAGEMENT & SYSTEM ANALYTICS
  // =========================================================================

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Cập nhật trạng thái tài khoản người dùng thành công')
  @Patch('admin/:userId/status')
  async updateUserAccountStatus(
    @Param('userId') userId: string,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest('user', 'PATCH', `/users/admin/${userId}/status`, body, headers);
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Lấy số liệu thống kê tổng thể hệ thống thành công')
  @Get('admin/analytics/overview')
  async getAdminSystemAnalytics(@Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('user', 'GET', '/users/admin/analytics/overview', undefined, headers);
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Lấy danh sách người dùng hệ thống thành công')
  @Get('admin/users')
  async getAllUsers(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('user', 'GET', `/users/admin/users${queryString ? '?' + queryString : ''}`, undefined, headers);
  }
}
