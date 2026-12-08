// Controller tiếp nhận và chuyển tiếp các API liên quan đến người dùng và thanh toán tại API Gateway.

import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Headers,
  HttpException,
  HttpStatus,
  Optional,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { IncomingHttpHeaders } from 'http';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import {
  Public,
  ResponseMessage,
  Roles,
  User,
  IUser,
  UserRole,
  RedisService,
  isStaffRole,
} from '@libs/common/src';

@Controller('users')
export class UserGatewayController {
  constructor(
    private readonly apiGatewayService: ApiGatewayService,
    @Optional() private readonly redisService?: RedisService,
  ) {}

  @Public()
  @ResponseMessage('Test Hello World từ User Service qua Gateway')
  @Get('hello')
  async getHelloUser(@Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest(
      'user',
      'GET',
      '/users/hello',
      undefined,
      headers,
    );
  }

  @ResponseMessage('Lấy thông tin hồ sơ người dùng thành công')
  @Get('profile')
  async getMyProfile(
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const customHeaders = {
      ...headers,
      'x-user-email': user?.email,
    };
    return this.apiGatewayService.forwardRequest(
      'user',
      'GET',
      `/users/profile/${user.user_id}`,
      undefined,
      customHeaders,
    );
  }

  @ResponseMessage('Lấy thông tin hồ sơ theo ID thành công')
  @Get('profile/:userId')
  async getProfileById(
    @Param('userId') userId: string,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    if (user?.user_id !== userId && !isStaffRole(user?.role)) {
      throw new ForbiddenException(
        'Bạn không có quyền truy cập hồ sơ của người dùng khác',
      );
    }
    return this.apiGatewayService.forwardRequest(
      'user',
      'GET',
      `/users/profile/${userId}`,
      undefined,
      headers,
    );
  }

  @ResponseMessage('Cập nhật hồ sơ người dùng thành công')
  @Put('profile')
  async updateMyProfile(
    @User() user: IUser,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'user',
      'PUT',
      `/users/profile/${user.user_id}`,
      body,
      headers,
    );
  }

  @ResponseMessage('Lấy cài đặt người dùng thành công')
  @Get('settings')
  async getMySettings(
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'user',
      'GET',
      `/users/settings/${user.user_id}`,
      undefined,
      headers,
    );
  }

  @ResponseMessage('Cập nhật cài đặt người dùng thành công')
  @Put('settings')
  async updateMySettings(
    @User() user: IUser,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    if (
      body.expected_user_id !== undefined &&
      body.expected_user_id !== user.user_id
    )
      throw new ForbiddenException('Settings account changed');
    const settings = { ...body };
    delete settings.expected_user_id;
    return this.apiGatewayService.forwardRequest(
      'user',
      'PUT',
      `/users/settings/${user.user_id}`,
      settings,
      headers,
    );
  }

  @ResponseMessage('Lấy thông tin Gamification thành công')
  @Get('gamification')
  async getMyGamification(
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'user',
      'GET',
      `/users/gamification/${user.user_id}`,
      undefined,
      headers,
    );
  }

  @Public()
  @ResponseMessage('Lấy bảng xếp hạng Leaderboard thành công')
  @Get('gamification/leaderboard')
  async getLeaderboard(
    @Query() query: Record<string, string>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest(
      'user',
      'GET',
      `/users/gamification/leaderboard/top${
        queryString ? '?' + queryString : ''
      }`,
      undefined,
      headers,
    );
  }

  @ResponseMessage('Kích hoạt Streak Freeze thành công')
  @Post('gamification/streak/freeze')
  async useStreakFreeze(
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'user',
      'POST',
      `/users/gamification/${user.user_id}/streak/freeze`,
      undefined,
      headers,
    );
  }

  @ResponseMessage('Lấy lịch sử hoạt động học tập theo ngày thành công')
  @Get('gamification/daily-activities')
  async getMyDailyActivities(
    @Query() query: Record<string, string>,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest(
      'user',
      'GET',
      `/users/gamification/${user.user_id}/daily-activities${
        queryString ? '?' + queryString : ''
      }`,
      undefined,
      headers,
    );
  }

  @ResponseMessage('Thiết lập mục tiêu ngày thành công')
  @Post('gamification/daily-goals')
  async setMyDailyGoal(
    @User() user: IUser,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'user',
      'POST',
      `/users/gamification/${user.user_id}/daily-goals`,
      body,
      headers,
    );
  }

  @ResponseMessage('Lấy danh sách mục tiêu ngày thành công')
  @Get('gamification/daily-goals')
  async getMyDailyGoals(
    @Query() query: Record<string, string>,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest(
      'user',
      'GET',
      `/users/gamification/${user.user_id}/daily-goals${
        queryString ? '?' + queryString : ''
      }`,
      undefined,
      headers,
    );
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Tạo danh hiệu thành tựu thành công')
  @Post('achievements')
  async createAchievement(
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'user',
      'POST',
      '/users/achievements',
      body,
      headers,
    );
  }

  @ResponseMessage('Lấy danh sách danh hiệu của tôi thành công')
  @Get('achievements')
  async getMyAchievements(
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'user',
      'GET',
      `/users/achievements?userId=${user.user_id}`,
      undefined,
      headers,
    );
  }

  @ResponseMessage('Nhận thưởng danh hiệu thành công')
  @Post('achievements/:id/claim')
  async claimAchievementReward(
    @Param('id') achievementId: string,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'user',
      'POST',
      `/users/achievements/${user.user_id}/claim/${achievementId}`,
      undefined,
      headers,
    );
  }

  @Public()
  @ResponseMessage('Lấy danh sách gói dịch vụ Subscription thành công')
  @Get('subscriptions/plans')
  async getAllSubscriptionPlans(@Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest(
      'user',
      'GET',
      '/users/subscriptions/plans',
      undefined,
      headers,
    );
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Tạo gói dịch vụ Subscription thành công')
  @Post('subscriptions/plans')
  async createSubscriptionPlan(
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'user',
      'POST',
      '/users/subscriptions/plans',
      body,
      headers,
    );
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Cập nhật gói dịch vụ Subscription thành công')
  @Put('subscriptions/plans/:id')
  async updateSubscriptionPlan(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'user',
      'PUT',
      `/users/subscriptions/plans/${id}`,
      body,
      headers,
    );
  }

  @ResponseMessage('Tạo đơn hàng thanh toán gói dịch vụ thành công')
  @Post('subscriptions/orders')
  async createPaymentOrder(
    @User() user: IUser,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'user',
      'POST',
      `/users/subscriptions/${user.user_id}/orders`,
      body,
      headers,
    );
  }

  @Public()
  @ResponseMessage('Kiểm tra trạng thái đơn hàng thanh toán thành công')
  @Get('subscriptions/orders/:orderCode/status')
  async getPaymentOrderStatus(
    @Param('orderCode') orderCode: string,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'user',
      'GET',
      `/users/subscriptions/orders/${orderCode}/status`,
      undefined,
      headers,
    );
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Lấy danh sách tất cả đơn hàng thành công')
  @Get('subscriptions/orders')
  async getAllPaymentOrders(
    @Query() query: Record<string, string>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest(
      'user',
      'GET',
      `/users/subscriptions/orders${queryString ? '?' + queryString : ''}`,
      undefined,
      headers,
    );
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Mô phỏng thanh toán thành công')
  @Post('subscriptions/orders/:orderCode/simulate')
  async simulatePaymentOrder(
    @Param('orderCode') orderCode: string,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'user',
      'POST',
      `/users/subscriptions/orders/${orderCode}/simulate`,
      undefined,
      headers,
    );
  }

  @Public()
  @ResponseMessage('Xử lý SePay Webhook thành công')
  @Post([
    'subscriptions/sepay-webhook',
    'payments/sepay-webhook',
    'sepay-webhook',
  ])
  async handleSepayWebhook(
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'user',
      'POST',
      '/users/subscriptions/sepay-webhook',
      body,
      headers,
    );
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Đăng ký gói dịch vụ thành công')
  @Post('subscriptions/subscribe')
  async subscribePlan(
    @User() user: IUser,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'user',
      'POST',
      `/users/subscriptions/${user.user_id}/subscribe`,
      body,
      headers,
    );
  }

  @ResponseMessage('Lấy gói đăng ký hiện tại của tôi thành công')
  @Get('subscriptions/my')
  async getMySubscription(
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'user',
      'GET',
      `/users/subscriptions/${user.user_id}/my`,
      undefined,
      headers,
    );
  }

  @ResponseMessage('Hủy gói đăng ký thành công')
  @Post('subscriptions/cancel')
  async cancelMySubscription(
    @User() user: IUser,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'user',
      'POST',
      `/users/subscriptions/${user.user_id}/cancel`,
      body,
      headers,
    );
  }

  @ResponseMessage('Lấy lịch sử đăng ký gói thành công')
  @Get('subscriptions/history')
  async getMySubscriptionHistory(
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'user',
      'GET',
      `/users/subscriptions/${user.user_id}/history`,
      undefined,
      headers,
    );
  }

  @ResponseMessage('Tạo ghi chú cá nhân thành công')
  @Post('notes')
  async createMyNote(
    @User() user: IUser,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'user',
      'POST',
      `/users/notes/${user.user_id}`,
      body,
      headers,
    );
  }

  @ResponseMessage('Lấy danh sách ghi chú thành công')
  @Get('notes')
  async getMyNotes(
    @Query() query: Record<string, string>,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest(
      'user',
      'GET',
      `/users/notes/${user.user_id}${queryString ? '?' + queryString : ''}`,
      undefined,
      headers,
    );
  }

  @ResponseMessage('Cập nhật ghi chú thành công')
  @Put('notes/:id')
  async updateMyNote(
    @Param('id') noteId: string,
    @User() user: IUser,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'user',
      'PUT',
      `/users/notes/${user.user_id}/${noteId}`,
      body,
      headers,
    );
  }

  @ResponseMessage('Xóa ghi chú thành công')
  @Delete('notes/:id')
  async deleteMyNote(
    @Param('id') noteId: string,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'user',
      'DELETE',
      `/users/notes/${user.user_id}/${noteId}`,
      undefined,
      headers,
    );
  }

  @ResponseMessage('Ghi nhận sự kiện hành vi thành công')
  @Post('behavior/track')
  async trackBehavior(
    @User() user: IUser,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'user',
      'POST',
      `/users/behavior/track/${user.user_id}`,
      body,
      headers,
    );
  }

  @Public()
  @ResponseMessage('Lấy thống kê đánh giá câu hỏi thường gặp thành công')
  @Get('support/faqs/votes')
  async getSupportFaqVotes(
    @User() user: IUser | undefined,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const query = user?.user_id
      ? `?userId=${encodeURIComponent(user.user_id)}`
      : '';
    return this.apiGatewayService.forwardRequest(
      'user',
      'GET',
      `/users/support/faqs/votes${query}`,
      undefined,
      headers,
    );
  }

  @ResponseMessage('Cập nhật đánh giá câu hỏi thường gặp thành công')
  @Post('support/faqs/:faqId/vote')
  async voteSupportFaq(
    @Param('faqId') faqId: string,
    @User() user: IUser,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'user',
      'POST',
      `/users/support/faqs/${encodeURIComponent(
        faqId,
      )}/vote/${encodeURIComponent(user.user_id)}`,
      body,
      headers,
    );
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Cập nhật trạng thái tài khoản người dùng thành công')
  @Patch('admin/:userId/status')
  async updateUserAccountStatus(
    @Param('userId') userId: string,
    @User() currentUser: IUser,
    @Body() body: { status?: string; reason?: string },
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const normalizedStatus = String(body?.status || '')
      .trim()
      .toUpperCase();
    if (!['ACTIVE', 'BLOCKED', 'SUSPENDED'].includes(normalizedStatus)) {
      throw new BadRequestException(
        'Trạng thái tài khoản không hợp lệ (ACTIVE, BLOCKED, SUSPENDED)',
      );
    }

    const targetProfile = (await this.apiGatewayService.forwardRequest(
      'user',
      'GET',
      `/users/profile/${encodeURIComponent(userId)}`,
      undefined,
      headers,
    )) as { user_id?: string; role?: string } | null;

    const resolvedUserId = targetProfile?.user_id || userId;
    const targetRole = String(targetProfile?.role || '')
      .trim()
      .toUpperCase();
    const actorRole = String(currentUser?.role || '')
      .trim()
      .toUpperCase();

    if (actorRole !== UserRole.ADMIN && isStaffRole(targetRole)) {
      throw new ForbiddenException(
        'Chỉ Quản trị viên (ADMIN) mới có quyền khóa hoặc mở khóa tài khoản nhân sự',
      );
    }

    if (
      resolvedUserId === currentUser?.user_id &&
      normalizedStatus !== 'ACTIVE'
    ) {
      throw new BadRequestException(
        'Không thể tự khóa tài khoản đang đăng nhập của chính bạn',
      );
    }

    const authStatus = normalizedStatus === 'ACTIVE' ? 'ACTIVE' : 'BLOCKED';
    await this.apiGatewayService.forwardRequest(
      'auth',
      'POST',
      `/auth/admin/users/${encodeURIComponent(resolvedUserId)}/update`,
      { status: authStatus },
      headers,
    );

    return this.apiGatewayService.forwardRequest(
      'user',
      'PATCH',
      `/users/admin/${encodeURIComponent(resolvedUserId)}/status`,
      { status: normalizedStatus, reason: body?.reason },
      headers,
    );
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Lấy số liệu thống kê tổng thể hệ thống thành công')
  @Get('admin/analytics/overview')
  async getAdminSystemAnalytics(@Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest(
      'user',
      'GET',
      '/users/admin/analytics/overview',
      undefined,
      headers,
    );
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Lấy danh sách người dùng hệ thống thành công')
  @Get('admin/users')
  async getAllUsers(
    @Query() query: Record<string, string>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest(
      'user',
      'GET',
      `/users/admin/users${queryString ? '?' + queryString : ''}`,
      undefined,
      headers,
    );
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage(
    'Khởi tạo lại toàn bộ dữ liệu học tập của học viên thành công',
  )
  @Post('admin/:userId/reset-data')
  async resetStudentData(
    @Param('userId') userId: string,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    if (!userId || !userId.trim()) {
      throw new BadRequestException('Mã học viên (userId) không hợp lệ');
    }

    try {
      const profile = (await this.apiGatewayService.forwardRequest(
        'user',
        'GET',
        `/users/profile/${userId}`,
        undefined,
        headers,
      )) as { role?: string } | null;
      const role = (profile?.role || '').toUpperCase();
      if (role === 'ADMIN') {
        throw new BadRequestException(
          'Không thể reset dữ liệu của tài khoản Quản trị viên (ADMIN)',
        );
      }
    } catch (err: unknown) {
      if (err instanceof BadRequestException) {
        throw err;
      }
    }

    const results = await Promise.allSettled([
      this.apiGatewayService.forwardRequest(
        'user',
        'POST',
        `/users/admin/${userId}/reset-data`,
        undefined,
        headers,
      ),
      this.apiGatewayService.forwardRequest(
        'course',
        'POST',
        `/courses/admin/users/${userId}/reset`,
        undefined,
        headers,
      ),
      this.apiGatewayService.forwardRequest(
        'progress',
        'POST',
        `/progress/admin/users/${userId}/reset`,
        undefined,
        headers,
      ),
      this.apiGatewayService.forwardRequest(
        'exam',
        'POST',
        `/exams/admin/users/${userId}/reset`,
        undefined,
        headers,
      ),
      this.apiGatewayService.forwardRequest(
        'practice',
        'POST',
        `/practice/admin/users/${userId}/reset`,
        undefined,
        headers,
      ),
      this.apiGatewayService.forwardRequest(
        'vocabulary',
        'POST',
        `/vocabulary/admin/users/${userId}/reset`,
        undefined,
        headers,
      ),
      this.apiGatewayService.forwardRequest(
        'ai',
        'POST',
        `/ai/admin/users/${userId}/reset`,
        undefined,
        headers,
      ),
      this.apiGatewayService.forwardRequest(
        'notification',
        'POST',
        `/notifications/admin/users/${userId}/reset`,
        undefined,
        headers,
      ),
    ]);

    const serviceNames = [
      'user',
      'course',
      'progress',
      'exam',
      'practice',
      'vocabulary',
      'ai',
      'notification',
    ] as const;
    const details: Record<string, unknown> = {};
    const failedServices: string[] = [];

    results.forEach((res, index) => {
      const svc = serviceNames[index];
      if (res.status === 'fulfilled') {
        details[svc] = res.value;
      } else {
        const errorMsg =
          res.reason?.message ||
          res.reason?.response?.message ||
          'Lỗi kết nối hoặc xử lý dịch vụ';
        details[svc] = { success: false, error: errorMsg };
        failedServices.push(svc);
      }
    });

    if (this.redisService) {
      try {
        await Promise.all([
          this.redisService.del(`active_session:${userId}:client`),
          this.redisService.del(`active_session:${userId}`),
          this.redisService.del(`user:profile:${userId}`),
          this.redisService.del(`user:premium:${userId}`),
          this.redisService.del(`user:quota:${userId}`),
        ]);
        await this.redisService.delByPattern(`*${userId}*`);
      } catch {}
    }

    if (failedServices.length > 0) {
      throw new HttpException(
        {
          success: false,
          message: `Khởi tạo lại dữ liệu học viên chưa hoàn tất. Dịch vụ gặp lỗi: ${failedServices.join(
            ', ',
          )}`,
          details,
        },
        HttpStatus.BAD_GATEWAY,
      );
    }

    return {
      success: true,
      message:
        'Khởi tạo lại toàn bộ dữ liệu học tập của học viên thành công trên tất cả dịch vụ',
      details,
    };
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Cập nhật gói học cho học viên thành công')
  @Patch('admin/:userId/subscription')
  async adminSetUserSubscription(
    @Param('userId') userId: string,
    @User() admin: IUser,
    @Body() body: { plan_slug: string },
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'user',
      'PATCH',
      `/users/admin/${userId}/subscription`,
      { plan_slug: body.plan_slug, admin_id: admin?.user_id },
      headers,
    );
  }
}
