// Controller tiếp nhận các API quản lý hồ sơ người dùng, gamification và thanh toán.

import { Body, Controller, Delete, Get, Headers, Ip, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { UserServiceService } from '@apps/user-service/src/user-service.service';
import { CreateUserProfileDto } from '@apps/user-service/src/dto/create-user-profile.dto';
import { UpdateUserProfileDto } from '@apps/user-service/src/dto/update-user-profile.dto';
import { UpdateUserSettingsDto } from '@apps/user-service/src/dto/update-user-settings.dto';
import { AddXpDto } from '@apps/user-service/src/dto/update-gamification.dto';
import { TrackBehaviorDto } from '@apps/user-service/src/dto/track-behavior.dto';
import { CreateAchievementDto } from '@apps/user-service/src/dto/create-achievement.dto';
import { CreateSubscriptionPlanDto, UpdateSubscriptionPlanDto } from '@apps/user-service/src/dto/subscription-plan.dto';
import { CancelSubscriptionDto, SubscribePlanDto } from '@apps/user-service/src/dto/user-subscription.dto';
import { CreatePaymentOrderDto, SePayWebhookDto } from '@apps/user-service/src/dto/payment-order.dto';
import { SetDailyGoalDto } from '@apps/user-service/src/dto/user-daily-goal.dto';
import { CreateUserNoteDto, UpdateUserNoteDto } from '@apps/user-service/src/dto/user-note.dto';
import { VoteSupportFaqDto } from '@apps/user-service/src/dto/support-faq-vote.dto';

@Controller('users')
export class UserServiceController {
  constructor(private readonly userServiceService: UserServiceService) {}

  @Get('hello')
  getHello(): string {
    return this.userServiceService.getHello();
  }

  @Post('profile/:userId')
  async createProfile(@Param('userId') userId: string, @Body() dto: CreateUserProfileDto) {
    return this.userServiceService.createProfile({ ...dto, user_id: userId });
  }

  @Get('profile/:userId')
  async getProfile(@Param('userId') userId: string, @Headers('x-user-email') email?: string) {
    return this.userServiceService.getProfile(userId, email);
  }

  @Put('profile/:userId')
  async updateProfile(@Param('userId') userId: string, @Body() dto: UpdateUserProfileDto) {
    return this.userServiceService.updateProfile(userId, dto);
  }

  @Patch(['profile/:userId/placement-score', 'profile/:userId'])
  async patchProfilePlacementScore(@Param('userId') userId: string, @Body() dto: UpdateUserProfileDto) {
    return this.userServiceService.updateProfile(userId, dto);
  }

  @Get('settings/:userId')
  async getSettings(@Param('userId') userId: string) {
    return this.userServiceService.getSettings(userId);
  }

  @Put('settings/:userId')
  async updateSettings(@Param('userId') userId: string, @Body() dto: UpdateUserSettingsDto) {
    return this.userServiceService.updateSettings(userId, dto);
  }

  @Get('gamification/:userId')
  async getGamification(@Param('userId') userId: string) {
    return this.userServiceService.getGamification(userId);
  }

  @Post('gamification/add-xp/:userId')
  async addXp(@Param('userId') userId: string, @Body() dto: AddXpDto) {
    const amount = dto.xp_amount !== undefined ? dto.xp_amount : (dto.amount !== undefined ? dto.amount : 10);
    return this.userServiceService.addXp(userId, amount, dto.source, dto.source_id, dto.description);
  }

  @Get('gamification/leaderboard/top')
  async getLeaderboard(
    @Query('timeframe') timeframe?: 'all' | 'weekly' | 'monthly' | 'streak' | 'study_time',
    @Query('limit') limit?: number,
  ) {
    return this.userServiceService.getLeaderboard(timeframe, limit ? Number(limit) : 20);
  }

  @Get('gamification/:userId/xp-logs')
  async getXpLogs(@Param('userId') userId: string, @Query('limit') limit?: number) {
    return this.userServiceService.getXpLogs(userId, limit ? Number(limit) : 30);
  }

  @Get('achievements')
  async getUserAchievements(@Query('userId') userId?: string) {
    return this.userServiceService.getAllAchievements(userId);
  }

  @Post('achievements/:userId/claim/:achievementId')
  async claimAchievementReward(@Param('userId') userId: string, @Param('achievementId') achievementId: string) {
    return this.userServiceService.claimAchievementReward(userId, achievementId);
  }

  @Post('achievements')
  async createAchievement(@Body() dto: CreateAchievementDto) {
    return this.userServiceService.createAchievement(dto);
  }

  @Post('subscriptions/plans')
  async createSubscriptionPlan(@Body() dto: CreateSubscriptionPlanDto) {
    return this.userServiceService.createSubscriptionPlan(dto);
  }

  @Put('subscriptions/plans/:id')
  async updateSubscriptionPlan(@Param('id') id: string, @Body() dto: UpdateSubscriptionPlanDto) {
    return this.userServiceService.updateSubscriptionPlan(id, dto);
  }

  @Get('subscriptions/plans')
  async getSubscriptionPlans() {
    return this.userServiceService.getAllSubscriptionPlans();
  }

  @Post('subscriptions/:userId/orders')
  async createPaymentOrder(@Param('userId') userId: string, @Body() dto: CreatePaymentOrderDto) {
    return this.userServiceService.createPaymentOrder(userId, dto);
  }

  @Get('subscriptions/orders')
  async getAllPaymentOrders(@Query() query: { page?: number; limit?: number; status?: string; search?: string }) {
    return this.userServiceService.getAllOrders(query);
  }

  @Get('subscriptions/orders/:orderCode/status')
  async getPaymentOrderStatus(@Param('orderCode') orderCode: string) {
    return this.userServiceService.getPaymentOrderStatus(orderCode);
  }

  @Post('subscriptions/orders/:orderCode/simulate')
  async simulatePaymentOrder(@Param('orderCode') orderCode: string, @Body() body?: { amount?: number }) {
    return this.userServiceService.simulatePaymentOrder(orderCode, body?.amount);
  }

  @Post('subscriptions/sepay-webhook')
  async handleSubscriptionSepayWebhook(
    @Headers('authorization') authHeader: string | undefined,
    @Body() payload: SePayWebhookDto,
  ) {
    return this.userServiceService.handleSePayWebhook(authHeader, payload);
  }

  @Post('payments/sepay-webhook')
  async handlePaymentsSepayWebhook(
    @Headers('authorization') authHeader: string | undefined,
    @Body() payload: SePayWebhookDto,
  ) {
    return this.userServiceService.handleSePayWebhook(authHeader, payload);
  }

  @Post('subscriptions/:userId/subscribe')
  async subscribePlan(@Param('userId') userId: string, @Body() dto: SubscribePlanDto) {
    return this.userServiceService.subscribePlan(userId, dto);
  }

  @Get('subscriptions/:userId/my')
  async getUserSubscription(@Param('userId') userId: string) {
    return this.userServiceService.getUserSubscription(userId);
  }

  @Post('subscriptions/:userId/cancel')
  async cancelSubscription(@Param('userId') userId: string, @Body() dto: CancelSubscriptionDto) {
    return this.userServiceService.cancelUserSubscription(userId, dto);
  }

  @Patch('admin/:userId/subscription')
  async adminSetUserPlan(
    @Param('userId') userId: string,
    @Body() body: { plan_slug: string; admin_id?: string },
  ) {
    return this.userServiceService.adminSetUserPlan(userId, body.plan_slug, body.admin_id);
  }

  @Get('subscriptions/:userId/history')
  async getSubscriptionHistory(@Param('userId') userId: string) {
    return this.userServiceService.getSubscriptionHistory(userId);
  }

  @Get('gamification/:userId/daily-activities')
  async getDailyActivities(@Param('userId') userId: string, @Query('days') days?: number) {
    return this.userServiceService.getDailyActivities(userId, days ? Number(days) : 30);
  }

  @Post('gamification/:userId/daily-goals')
  async setDailyGoal(@Param('userId') userId: string, @Body() dto: SetDailyGoalDto) {
    return this.userServiceService.setDailyGoal(userId, dto);
  }

  @Get('gamification/:userId/daily-goals')
  async getDailyGoals(@Param('userId') userId: string, @Query('date') date?: string) {
    return this.userServiceService.getDailyGoals(userId, date);
  }

  @Post('gamification/:userId/streak/freeze')
  async useStreakFreeze(@Param('userId') userId: string) {
    return this.userServiceService.useStreakFreeze(userId);
  }

  @Post('notes/:userId')
  async createNote(@Param('userId') userId: string, @Body() dto: CreateUserNoteDto) {
    return this.userServiceService.createUserNote(userId, dto);
  }

  @Get('notes/:userId')
  async getUserNotes(
    @Param('userId') userId: string,
    @Query('target_type') targetType?: string,
    @Query('target_id') targetId?: string,
  ) {
    return this.userServiceService.getUserNotes(userId, targetType, targetId);
  }

  @Put('notes/:userId/:noteId')
  async updateNote(
    @Param('userId') userId: string,
    @Param('noteId') noteId: string,
    @Body() dto: UpdateUserNoteDto,
  ) {
    return this.userServiceService.updateUserNote(userId, noteId, dto);
  }

  @Delete('notes/:userId/:noteId')
  async deleteUserNote(@Param('userId') userId: string, @Param('noteId') noteId: string) {
    return this.userServiceService.deleteUserNote(userId, noteId);
  }

  @Get('support/faqs/votes')
  async getSupportFaqVotes(@Query('userId') userId?: string) {
    return this.userServiceService.getSupportFaqVotes(userId);
  }

  @Post('support/faqs/:faqId/vote/:userId')
  async voteSupportFaq(
    @Param('faqId') faqId: string,
    @Param('userId') userId: string,
    @Body() dto: VoteSupportFaqDto,
  ) {
    return this.userServiceService.voteSupportFaq(userId, faqId, dto);
  }

  @Post('behavior/track/:userId')
  async trackBehavior(
    @Param('userId') userId: string,
    @Body() dto: TrackBehaviorDto,
    @Ip() clientIp: string,
    @Headers('x-forwarded-for') forwardedHeader?: string | string[],
    @Headers('user-agent') userAgentHeader?: string,
  ) {
    const ip = typeof forwardedHeader === 'string'
      ? forwardedHeader
      : (Array.isArray(forwardedHeader) && forwardedHeader.length > 0 ? forwardedHeader[0] : (clientIp || '127.0.0.1'));
    const userAgent = userAgentHeader || 'Unknown Agent';
    return this.userServiceService.trackBehavior(userId, dto, ip, userAgent);
  }

  @Patch('admin/:id/status')
  async updateUserAccountStatus(
    @Param('id') id: string,
    @Body() body: { status: 'ACTIVE' | 'BLOCKED' | 'SUSPENDED'; reason?: string },
  ) {
    return this.userServiceService.updateUserAccountStatus(id, body.status, body.reason);
  }

  @Get('admin/analytics/overview')
  async getAdminSystemAnalytics() {
    return this.userServiceService.getAdminSystemAnalytics();
  }

  @Get('admin/users')
  async getAllUsers(
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('search') search?: string,
    @Query('role') role?: string,
    @Query('staffOnly') staffOnly?: string,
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
      staffOnly,
      status,
      plan,
      sortBy,
      sortOrder,
    });
  }

  @Post('internal/public-profiles')
  async getPublicProfilesByIds(@Body() body: { user_ids?: string[] }) {
    return this.userServiceService.getPublicProfilesByIds(body?.user_ids || []);
  }

  @Post('admin/:userId/reset-data')
  async resetUserData(@Param('userId') userId: string) {
    return this.userServiceService.resetUserData(userId);
  }
}
