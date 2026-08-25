import { Body, Controller, Delete, Get, Headers, Param, Patch, Post, Put, Query, Req } from '@nestjs/common';
import { Request } from 'express';
import { UserServiceService } from '@apps/user-service/src/user-service.service';
import { CreateUserProfileDto } from '@apps/user-service/src/dto/create-user-profile.dto';
import { UpdateUserProfileDto } from '@apps/user-service/src/dto/update-user-profile.dto';
import { UpdateUserSettingsDto } from '@apps/user-service/src/dto/update-user-settings.dto';
import { AddXpDto } from '@apps/user-service/src/dto/update-gamification.dto';
import { TrackBehaviorDto } from '@apps/user-service/src/dto/track-behavior.dto';
import { CreateAchievementDto } from '@apps/user-service/src/dto/create-achievement.dto';
import { CreateSubscriptionPlanDto } from '@apps/user-service/src/dto/subscription-plan.dto';
import { CancelSubscriptionDto, SubscribePlanDto } from '@apps/user-service/src/dto/user-subscription.dto';
import { SetDailyGoalDto } from '@apps/user-service/src/dto/user-daily-goal.dto';
import { CreateUserNoteDto, UpdateUserNoteDto } from '@apps/user-service/src/dto/user-note.dto';
import { ResponseMessage } from '@libs/common/src';

@Controller('users')
export class UserServiceController {
  constructor(private readonly userServiceService: UserServiceService) {}

  @Get('hello')
  getHello(): string {
    return this.userServiceService.getHello();
  }

  // =========================================================================
  // 1. PROFILE & SETTINGS
  // =========================================================================

  @ResponseMessage('Tạo hồ sơ người dùng thành công')
  @Post('profile/:userId')
  async createProfile(@Param('userId') userId: string, @Body() dto: CreateUserProfileDto) {
    return this.userServiceService.createProfile({ ...dto, user_id: userId });
  }

  @ResponseMessage('Lấy thông tin hồ sơ và tiến độ thành công')
  @Get('profile/:userId')
  async getProfile(@Param('userId') userId: string, @Headers('x-user-email') email?: string) {
    return this.userServiceService.getProfile(userId, email);
  }

  @ResponseMessage('Cập nhật hồ sơ thành công')
  @Put('profile/:userId')
  async updateProfile(@Param('userId') userId: string, @Body() dto: UpdateUserProfileDto) {
    return this.userServiceService.updateProfile(userId, dto);
  }

  @ResponseMessage('Lấy cài đặt người dùng thành công')
  @Get('settings/:userId')
  async getSettings(@Param('userId') userId: string) {
    return this.userServiceService.getSettings(userId);
  }

  @ResponseMessage('Cập nhật cài đặt người dùng thành công')
  @Put('settings/:userId')
  async updateSettings(@Param('userId') userId: string, @Body() dto: UpdateUserSettingsDto) {
    return this.userServiceService.updateSettings(userId, dto);
  }

  // =========================================================================
  // 2. GAMIFICATION & LEADERBOARD
  // =========================================================================

  @ResponseMessage('Lấy thông tin gamification thành công')
  @Get('gamification/:userId')
  async getGamification(@Param('userId') userId: string) {
    return this.userServiceService.getGamification(userId);
  }

  @ResponseMessage('Cộng điểm kinh nghiệm thành công')
  @Post('gamification/add-xp/:userId')
  async addXp(@Param('userId') userId: string, @Body() dto: AddXpDto) {
    const amount = dto.xp_amount || dto.amount || 10;
    return this.userServiceService.addXp(userId, amount, dto.source, dto.source_id, dto.description);
  }


  @ResponseMessage('Lấy bảng xếp hạng thành công')
  @Get('gamification/leaderboard/top')
  async getLeaderboard(
    @Query('timeframe') timeframe?: 'all' | 'weekly' | 'monthly',
    @Query('limit') limit?: number,
  ) {
    return this.userServiceService.getLeaderboard(timeframe, limit ? Number(limit) : 20);
  }

  @ResponseMessage('Lấy lịch sử biến động XP thành công')
  @Get('gamification/:userId/xp-logs')
  async getXpLogs(@Param('userId') userId: string, @Query('limit') limit?: number) {
    return this.userServiceService.getXpLogs(userId, limit ? Number(limit) : 30);
  }

  // =========================================================================
  // 3. ACHIEVEMENTS
  // =========================================================================

  @ResponseMessage('Lấy danh sách thành tựu của người dùng thành công')
  @Get('achievements')
  async getUserAchievements(@Query('userId') userId?: string) {
    return this.userServiceService.getAllAchievements(userId);
  }

  @ResponseMessage('Nhận thưởng danh hiệu thành công')
  @Post('achievements/:userId/claim/:achievementId')
  async claimAchievementReward(@Param('userId') userId: string, @Param('achievementId') achievementId: string) {
    return this.userServiceService.claimAchievementReward(userId, achievementId);
  }

  @ResponseMessage('Tạo thành tựu mới thành công')
  @Post('achievements')
  async createAchievement(@Body() dto: CreateAchievementDto) {
    return this.userServiceService.createAchievement(dto);
  }

  // =========================================================================
  // 4. SUBSCRIPTION PLANS & USER SUBSCRIPTIONS
  // =========================================================================

  @ResponseMessage('Tạo gói cước mới thành công')
  @Post('subscriptions/plans')
  async createSubscriptionPlan(@Body() dto: CreateSubscriptionPlanDto) {
    return this.userServiceService.createSubscriptionPlan(dto);
  }

  @ResponseMessage('Lấy danh sách gói cước thành công')
  @Get('subscriptions/plans')
  async getSubscriptionPlans() {
    return this.userServiceService.getAllSubscriptionPlans();
  }

  @ResponseMessage('Đăng ký gói cước thành công')
  @Post('subscriptions/:userId/subscribe')
  async subscribePlan(@Param('userId') userId: string, @Body() dto: SubscribePlanDto) {
    return this.userServiceService.subscribePlan(userId, dto);
  }

  @ResponseMessage('Lấy thông tin gói cước người dùng thành công')
  @Get('subscriptions/:userId/my')
  async getUserSubscription(@Param('userId') userId: string) {
    return this.userServiceService.getUserSubscription(userId);
  }

  @ResponseMessage('Hủy gói cước thành công')
  @Post('subscriptions/:userId/cancel')
  async cancelSubscription(@Param('userId') userId: string, @Body() dto: CancelSubscriptionDto) {
    return this.userServiceService.cancelUserSubscription(userId, dto);
  }

  @ResponseMessage('Lấy lịch sử đăng ký gói cước thành công')
  @Get('subscriptions/:userId/history')
  async getSubscriptionHistory(@Param('userId') userId: string) {
    return this.userServiceService.getSubscriptionHistory(userId);
  }

  // =========================================================================
  // 5. DAILY GOALS & ACTIVITIES & STREAK FREEZE
  // =========================================================================

  @ResponseMessage('Lấy hoạt động học tập hằng ngày thành công')
  @Get('gamification/:userId/daily-activities')
  async getDailyActivities(@Param('userId') userId: string, @Query('days') days?: number) {
    return this.userServiceService.getDailyActivities(userId, days ? Number(days) : 30);
  }

  @ResponseMessage('Thiết lập mục tiêu hằng ngày thành công')
  @Post('gamification/:userId/daily-goals')
  async setDailyGoal(@Param('userId') userId: string, @Body() dto: SetDailyGoalDto) {
    return this.userServiceService.setDailyGoal(userId, dto);
  }

  @ResponseMessage('Lấy danh sách mục tiêu hằng ngày thành công')
  @Get('gamification/:userId/daily-goals')
  async getDailyGoals(@Param('userId') userId: string, @Query('date') date?: string) {
    return this.userServiceService.getDailyGoals(userId, date);
  }

  @ResponseMessage('Sử dụng đóng băng chuỗi ngày thành công')
  @Post('gamification/:userId/streak/freeze')
  async useStreakFreeze(@Param('userId') userId: string) {
    return this.userServiceService.useStreakFreeze(userId);
  }

  // =========================================================================
  // 6. USER STUDY NOTES
  // =========================================================================

  @ResponseMessage('Tạo ghi chú học tập thành công')
  @Post('notes/:userId')
  async createNote(@Param('userId') userId: string, @Body() dto: CreateUserNoteDto) {
    return this.userServiceService.createUserNote(userId, dto);
  }

  @ResponseMessage('Lấy danh sách ghi chú thành công')
  @Get('notes/:userId')
  async getUserNotes(
    @Param('userId') userId: string,
    @Query('target_type') targetType?: string,
    @Query('target_id') targetId?: string,
  ) {
    return this.userServiceService.getUserNotes(userId, targetType, targetId);
  }

  @ResponseMessage('Cập nhật ghi chú thành công')
  @Put('notes/:userId/:noteId')
  async updateNote(
    @Param('userId') userId: string,
    @Param('noteId') noteId: string,
    @Body() dto: UpdateUserNoteDto,
  ) {
    return this.userServiceService.updateUserNote(userId, noteId, dto);
  }

  @ResponseMessage('Xóa ghi chú thành công')
  @Delete('notes/:userId/:noteId')
  async deleteUserNote(@Param('userId') userId: string, @Param('noteId') noteId: string) {
    return this.userServiceService.deleteUserNote(userId, noteId);
  }

  // =========================================================================
  // 7. BEHAVIOR TRACKING
  // =========================================================================

  @ResponseMessage('Ghi nhận sự kiện hành vi thành công')
  @Post('behavior/track/:userId')
  async trackBehavior(
    @Param('userId') userId: string,
    @Body() dto: TrackBehaviorDto,
    @Req() req: Request,
  ) {
    const forwardedHeader = req.headers['x-forwarded-for'];
    const ip = (typeof forwardedHeader === 'string' ? forwardedHeader : Array.isArray(forwardedHeader) ? forwardedHeader[0] : req.ip) || '127.0.0.1';
    const userAgent = req.headers['user-agent'] || 'Unknown Agent';
    return this.userServiceService.trackBehavior(userId, dto, ip, userAgent);
  }

  // =========================================================================
  // 8. ADMIN MANAGEMENT & SYSTEM ANALYTICS
  // =========================================================================

  @ResponseMessage('Cập nhật trạng thái tài khoản người dùng thành công')
  @Patch('admin/:id/status')
  async updateUserAccountStatus(
    @Param('id') id: string,
    @Body() body: { status: 'ACTIVE' | 'BLOCKED' | 'SUSPENDED'; reason?: string },
  ) {
    return this.userServiceService.updateUserAccountStatus(id, body.status, body.reason);
  }

  @ResponseMessage('Lấy thống kê phân tích tổng quan hệ thống thành công')
  @Get('admin/analytics/overview')
  async getAdminSystemAnalytics() {
    return this.userServiceService.getAdminSystemAnalytics();
  }

  @ResponseMessage('Lấy danh sách người dùng hệ thống thành công')
  @Get('admin/users')
  async getAllUsers(
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('search') search?: string,
    @Query('role') role?: string,
    @Query('status') status?: string,
    @Query('plan') plan?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortOrder') sortOrder?: 'asc' | 'desc',
  ) {
    return this.userServiceService.getAllUsers({
      page,
      limit,
      search,
      role,
      status,
      plan,
      sortBy,
      sortOrder,
    });
  }
}
