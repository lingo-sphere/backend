import { Body, Controller, Get, Headers, Param, Post, Put, Query } from '@nestjs/common';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import { Public, ResponseMessage, Roles, User, UserRole, IUser } from '@libs/common/src';

@Controller('users')
export class UserGatewayController {
  constructor(private readonly apiGatewayService: ApiGatewayService) {}

  @Public()
  @ResponseMessage('Test Hello World từ User Service qua Gateway')
  @Get('hello')
  async getHelloUser(@Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('user', 'GET', '/users/hello', undefined, headers);
  }

  // =========================================================================
  // 1. PROFILE & SETTINGS
  // =========================================================================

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

  // =========================================================================
  // 2. GAMIFICATION (XP, LEADERBOARD, STREAKS)
  // =========================================================================

  @ResponseMessage('Lấy thông tin Gamification thành công')
  @Get('gamification')
  async getMyGamification(@User() user: IUser, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('user', 'GET', `/users/gamification/${user.user_id}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Cộng điểm XP thành công')
  @Post('gamification/xp')
  async addXp(@User() user: IUser, @Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('user', 'POST', `/users/gamification/${user.user_id}/xp`, body, headers);
  }

  @Public()
  @ResponseMessage('Lấy bảng xếp hạng Leaderboard thành công')
  @Get('gamification/leaderboard')
  async getLeaderboard(@Query() query: any, @Headers() headers: any) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('user', 'GET', `/users/gamification/leaderboard/top${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @ResponseMessage('Lấy lịch sử biến động XP thành công')
  @Get('gamification/xp-logs')
  async getMyXpLogs(@Query() query: any, @User() user: IUser, @Headers() headers: any) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('user', 'GET', `/users/gamification/${user.user_id}/xp-logs${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @ResponseMessage('Kích hoạt Streak Freeze thành công')
  @Post('gamification/streak/freeze')
  async useStreakFreeze(@User() user: IUser, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('user', 'POST', `/users/gamification/${user.user_id}/streak/freeze`, undefined, headers);
  }

  @ResponseMessage('Lấy lịch sử hoạt động học tập theo ngày thành công')
  @Get('gamification/daily-activities')
  async getMyDailyActivities(@Query() query: any, @User() user: IUser, @Headers() headers: any) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('user', 'GET', `/users/gamification/${user.user_id}/daily-activities${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  // =========================================================================
  // 3. BEHAVIOR TRACKING (ANALYTICS)
  // =========================================================================

  @ResponseMessage('Ghi nhận sự kiện hành vi thành công')
  @Post('behavior/track')
  async trackBehavior(@User() user: IUser, @Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('user', 'POST', `/users/behavior/track/${user.user_id}`, body, headers);
  }

  // =========================================================================
  // 4. ACHIEVEMENTS & BADGES
  // =========================================================================

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Tạo danh hiệu thành tựu thành công')
  @Post('achievements')
  async createAchievement(@Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('user', 'POST', '/users/achievements', body, headers);
  }

  @ResponseMessage('Lấy danh sách danh hiệu của tôi thành công')
  @Get('achievements')
  async getMyAchievements(@User() user: IUser, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('user', 'GET', `/users/achievements?userId=${user.user_id}`, undefined, headers);
  }

  @ResponseMessage('Nhận thưởng danh hiệu thành công')
  @Post('achievements/:id/claim')
  async claimAchievementReward(@Param('id') achievementId: string, @User() user: IUser, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('user', 'POST', `/users/achievements/${user.user_id}/claim/${achievementId}`, undefined, headers);
  }
}
