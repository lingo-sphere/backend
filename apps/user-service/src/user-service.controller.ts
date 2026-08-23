import { Body, Controller, Get, Headers, Param, Post, Put, Query, Req } from '@nestjs/common';
import { UserServiceService } from '@apps/user-service/src/user-service.service';
import { CreateUserProfileDto } from '@apps/user-service/src/dto/create-user-profile.dto';
import { UpdateUserProfileDto } from '@apps/user-service/src/dto/update-user-profile.dto';
import { UpdateUserSettingsDto } from '@apps/user-service/src/dto/update-user-settings.dto';
import { AddXpDto } from '@apps/user-service/src/dto/update-gamification.dto';
import { TrackBehaviorDto } from '@apps/user-service/src/dto/track-behavior.dto';
import { CreateAchievementDto } from '@apps/user-service/src/dto/create-achievement.dto';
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
  @Post('internal/create-profile')
  async createProfile(@Body() dto: CreateUserProfileDto) {
    return this.userServiceService.createProfile(dto);
  }

  @ResponseMessage('Lấy thông tin hồ sơ người dùng thành công')
  @Get('profile/:userId')
  async getProfile(@Param('userId') userId: string, @Headers('x-user-email') userEmail?: string) {
    return this.userServiceService.getProfile(userId, userEmail);
  }

  @ResponseMessage('Cập nhật hồ sơ người dùng thành công')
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
  // 2. GAMIFICATION & LEADERBOARDS
  // =========================================================================

  @ResponseMessage('Lấy thông tin Gamification thành công')
  @Get('gamification/:userId')
  async getGamification(@Param('userId') userId: string) {
    return this.userServiceService.getGamification(userId);
  }

  @ResponseMessage('Cộng điểm XP thành công')
  @Post('gamification/:userId/xp')
  async addXp(@Param('userId') userId: string, @Body() dto: AddXpDto) {
    return this.userServiceService.addXp(userId, dto.xp_amount);
  }

  @ResponseMessage('Lấy bảng xếp hạng Leaderboard thành công')
  @Get('gamification/leaderboard/top')
  async getLeaderboard(@Query('period') period?: 'all' | 'weekly' | 'monthly', @Query('limit') limit?: number) {
    return this.userServiceService.getLeaderboard(period, limit ? Number(limit) : 20);
  }

  @ResponseMessage('Lấy lịch sử biến động XP thành công')
  @Get('gamification/:userId/xp-logs')
  async getXpLogs(@Param('userId') userId: string, @Query('limit') limit?: number) {
    return this.userServiceService.getXpLogs(userId, limit ? Number(limit) : 30);
  }

  @ResponseMessage('Kích hoạt Streak Freeze bảo vệ chuỗi học thành công')
  @Post('gamification/:userId/streak/freeze')
  async useStreakFreeze(@Param('userId') userId: string) {
    return this.userServiceService.useStreakFreeze(userId);
  }

  // =========================================================================
  // 3. DAILY ACTIVITIES
  // =========================================================================

  @ResponseMessage('Lấy lịch sử hoạt động học tập theo ngày thành công')
  @Get('gamification/:userId/daily-activities')
  async getDailyActivities(@Param('userId') userId: string, @Query('days') days?: number) {
    return this.userServiceService.getDailyActivities(userId, days ? Number(days) : 30);
  }

  // =========================================================================
  // 4. BEHAVIOR TRACKING
  // =========================================================================

  @ResponseMessage('Ghi nhận sự kiện hành vi thành công')
  @Post('behavior/track/:userId')
  async trackBehavior(
    @Param('userId') userId: string,
    @Body() dto: TrackBehaviorDto,
    @Req() req: any,
  ) {
    const ip = req.headers['x-forwarded-for'] || req.ip;
    const userAgent = req.headers['user-agent'];
    return this.userServiceService.trackBehavior(userId, dto, ip, userAgent);
  }

  // =========================================================================
  // 5. ACHIEVEMENTS
  // =========================================================================

  @ResponseMessage('Tạo danh hiệu thành tựu thành công')
  @Post('achievements')
  async createAchievement(@Body() dto: CreateAchievementDto) {
    return this.userServiceService.createAchievement(dto);
  }

  @ResponseMessage('Lấy danh sách danh hiệu thành công')
  @Get('achievements')
  async getAllAchievements(@Query('userId') userId?: string) {
    return this.userServiceService.getAllAchievements(userId);
  }

  @ResponseMessage('Nhận thưởng danh hiệu thành công')
  @Post('achievements/:userId/claim/:achievementId')
  async claimAchievementReward(
    @Param('userId') userId: string,
    @Param('achievementId') achievementId: string,
  ) {
    return this.userServiceService.claimAchievementReward(userId, achievementId);
  }
}
