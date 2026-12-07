// Service xử lý thông tin tài khoản, thống kê học tập, thành tích và tiêu thụ sự kiện hàng đợi.

import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { IdempotencyService, OutboxService, RabbitMQService } from '@libs/common/src';
import { XpSourceType } from '@apps/user-service/src/schemas/user-xp-log.schema';
import { CreateUserProfileDto } from '@apps/user-service/src/dto/create-user-profile.dto';
import { UpdateUserProfileDto } from '@apps/user-service/src/dto/update-user-profile.dto';
import { UpdateUserSettingsDto } from '@apps/user-service/src/dto/update-user-settings.dto';
import { TrackBehaviorDto } from '@apps/user-service/src/dto/track-behavior.dto';
import { CreateAchievementDto } from '@apps/user-service/src/dto/create-achievement.dto';
import { CreateSubscriptionPlanDto, UpdateSubscriptionPlanDto } from '@apps/user-service/src/dto/subscription-plan.dto';
import { CancelSubscriptionDto, SubscribePlanDto } from '@apps/user-service/src/dto/user-subscription.dto';
import { CreatePaymentOrderDto, SePayWebhookDto } from '@apps/user-service/src/dto/payment-order.dto';
import { SetDailyGoalDto } from '@apps/user-service/src/dto/user-daily-goal.dto';
import { CreateUserNoteDto, UpdateUserNoteDto } from '@apps/user-service/src/dto/user-note.dto';
import { VoteSupportFaqDto } from '@apps/user-service/src/dto/support-faq-vote.dto';

import { UserProfileService } from '@apps/user-service/src/services/user-profile.service';
import { UserGamificationService } from '@apps/user-service/src/services/user-gamification.service';
import { UserAchievementService } from '@apps/user-service/src/services/user-achievement.service';
import { UserSubscriptionService } from '@apps/user-service/src/services/user-subscription.service';
import { UserNoteService } from '@apps/user-service/src/services/user-note.service';
import { SupportFaqVoteService } from '@apps/user-service/src/services/support-faq-vote.service';

interface UserProfileQueueData {
  event_id?: string;
  user_id: string;
  email: string;
  full_name: string;
  role?: string;
  status?: string;
}

interface UserLearningActivityQueueData {
  event_id?: string;
  user_id: string;
  xp_earned?: number;
  event?: string;
  session_id?: string;
  attempt_id?: string;
  submission_id?: string;
  srs_id?: string;
  exercise_id?: string;
  lesson_id?: string;
  module_id?: string;
  course_id?: string;
  duration_seconds?: number;
}

interface UserXpQueueData {
  event_id?: string;
  user_id: string;
  xp_gained: number;
  source_id?: string;
  description?: string;
}

const SESSION_LEVEL_EVENTS = new Set<string>([
  'LESSON_COMPLETED',
  'PRACTICE_COMPLETED',
  'LISTENING_COMPLETED',
  'READING_COMPLETED',
  'GRAMMAR_COMPLETED',
  'SPEAKING_COMPLETED',
  'WRITING_COMPLETED',
  'VOCABULARY_SESSION_COMPLETED',
  'EXAM_COMPLETED',
  'TOEIC_ATTEMPT_SUBMITTED',
  'CHALLENGE_TEST_PASSED',
  'POST_MINI_TEST_COMPLETED',
]);

@Injectable()
export class UserServiceService implements OnModuleInit {
  private readonly logger = new Logger(UserServiceService.name);

  constructor(
    private readonly profileService: UserProfileService,
    private readonly gamificationService: UserGamificationService,
    private readonly achievementService: UserAchievementService,
    private readonly subscriptionService: UserSubscriptionService,
    private readonly noteService: UserNoteService,
    private readonly supportFaqVoteService: SupportFaqVoteService,
    private readonly rabbitMQService: RabbitMQService,
    private readonly outboxService: OutboxService,
    private readonly idempotencyService: IdempotencyService,
  ) {}

  async onModuleInit() {
    this.listenToUserQueues();
    await this.subscriptionService.seedDefaultPlans();
  }

  private async listenToUserQueues() {
    await this.rabbitMQService.consume<UserProfileQueueData>('user_profile_queue', async (data) => {
      if (!data || !data.user_id || !data.email || !data.full_name) return;

      const profileKey = data.event_id || `profile:${data.user_id}`;
      const isAllowed = await this.idempotencyService.checkAndLock(`user_profile:${profileKey}`);
      if (!isAllowed) {
        this.logger.warn(`[UserProfile Queue] Bỏ qua sự kiện tạo profile trùng lặp: [${profileKey}]`);
        return;
      }

      try {
        await this.profileService.createProfile({
          user_id: data.user_id,
          email: data.email,
          full_name: data.full_name,
          role: data.role,
          status: data.status,
        });
        await this.idempotencyService.markSuccess(`user_profile:${profileKey}`);
      } catch (err: unknown) {
        await this.idempotencyService.unlock(`user_profile:${profileKey}`);
        const msg = (err as Error)?.message || 'Lỗi không xác định';
        this.logger.error(`Error processing user_profile_queue: ${msg}`);
        throw err;
      }
    });

    await this.rabbitMQService.consume<UserLearningActivityQueueData>('user_queue', async (data) => {
      if (!data || !data.user_id) return;
      const userId = data.user_id;
      const xp = typeof data.xp_earned === 'number' ? data.xp_earned : 0;
      const event = data.event ? data.event : 'PRACTICE_COMPLETED';
      const fallbackId =
        data.session_id ||
        data.attempt_id ||
        data.submission_id ||
        data.srs_id ||
        data.exercise_id ||
        data.lesson_id ||
        data.module_id ||
        data.course_id ||
        'single';
      const eventKey = data.event_id || `${event}:${userId}:${fallbackId}`;

      const isAllowed = await this.idempotencyService.checkAndLock(`user_queue:${eventKey}`);
      if (!isAllowed) {
        this.logger.warn(`[User Queue] Bỏ qua sự kiện trùng lặp: [${eventKey}]`);
        return;
      }

      try {
        this.logger.log(`📥 Nhận sự kiện [${event}] cho User: ${userId}, XP: +${xp}`);

        if (xp && xp > 0) {
          let sourceType = XpSourceType.PRACTICE_COMPLETE;
          if (event === 'LESSON_COMPLETED') sourceType = XpSourceType.LESSON_COMPLETE;
          else if (event === 'MODULE_COMPLETED') sourceType = XpSourceType.MODULE_COMPLETE;
          else if (event === 'COURSE_COMPLETED') sourceType = XpSourceType.COURSE_COMPLETE;
          else if (event === 'CHALLENGE_TEST_PASSED' || event === 'POST_MINI_TEST_COMPLETED') sourceType = XpSourceType.CHALLENGE_PASSED;
          else if (event === 'TOEIC_ATTEMPT_SUBMITTED') sourceType = XpSourceType.EXAM_PASS;

          const sourceId = data.session_id ? data.session_id : (data.exercise_id ? data.exercise_id : (data.lesson_id ? data.lesson_id : ''));
          await this.gamificationService.addXp(userId, xp, sourceType, sourceId, `Hoàn thành ${event}`);
        }

        const streakResult = await this.gamificationService.updateStreak(userId);
        if (streakResult && streakResult.streakUpdated) {
          try {
            await this.outboxService.createEvent('notification_queue', 'STREAK_UPDATED', {
              event: 'STREAK_UPDATED',
              user_id: userId,
              streak_days: streakResult.current_streak,
              is_new_record: streakResult.is_new_record,
              streak_freezes_left: streakResult.gamification?.streak_freezes_left,
              timestamp: new Date().toISOString(),
            });
            this.logger.log(`🔥 [Streak] Đã gửi thông báo cập nhật chuỗi Streak ${streakResult.current_streak} ngày cho User: ${userId}`);
          } catch (notifErr: any) {
            this.logger.warn(`Không thể gửi notification STREAK_UPDATED: ${notifErr?.message}`);
          }
        }

        const rawDurationSeconds =
          typeof data.duration_seconds === 'number' &&
          Number.isFinite(data.duration_seconds) &&
          data.duration_seconds > 0
            ? data.duration_seconds
            : 0;
        const isSessionLevelEvent =
          SESSION_LEVEL_EVENTS.has(event) || event.endsWith('_SUBMITTED');
        const minutes = isSessionLevelEvent
          ? rawDurationSeconds > 0
            ? Math.max(1, Math.round(rawDurationSeconds / 60))
            : 1
          : rawDurationSeconds >= 30
            ? Math.round(rawDurationSeconds / 60)
            : 0;
        await this.gamificationService.recordDailyActivity(userId, {
          xpEarned: xp,
          minutesSpent: minutes,
          practicesCompleted: event.includes('PRACTICE') || event.includes('LISTENING') || event.includes('SPEAKING') || event.includes('WRITING') || event.includes('READING') || event.includes('GRAMMAR') || event.includes('VOCABULARY') || event.includes('PRONUNCIATION') || event.includes('SRS') ? 1 : 0,
          lessonsCompleted: event === 'LESSON_COMPLETED' ? 1 : 0,
          examsCompleted: event === 'TOEIC_ATTEMPT_SUBMITTED' ? 1 : 0,
          vocabReviewed: (data as any).vocab_reviewed || 0,
        });

        if (event === 'USER_PLACEMENT_COMPLETED') {
          const placementPayload = data as unknown as {
            placement_test_score?: number;
            placement_listening_score?: number;
            placement_reading_score?: number;
            placement_speaking_score?: number;
            placement_writing_score?: number;
            placement_skills_type?: string;
            placement_tested_at?: string;
          };
          const is4Skills = placementPayload.placement_skills_type === '4SKILLS';
          const updateData: Record<string, unknown> = {
            placement_test_score: placementPayload.placement_test_score,
            placement_listening_score: placementPayload.placement_listening_score,
            placement_reading_score: placementPayload.placement_reading_score,
            placement_speaking_score: placementPayload.placement_speaking_score,
            placement_writing_score: placementPayload.placement_writing_score,
            placement_skills_type: placementPayload.placement_skills_type,
            placement_tested_at: placementPayload.placement_tested_at,
            current_estimated_score: placementPayload.placement_test_score,
          };

          if (is4Skills) {
            updateData.placement_4skills_test_score = placementPayload.placement_test_score;
            updateData.placement_4skills_listening_score = placementPayload.placement_listening_score;
            updateData.placement_4skills_reading_score = placementPayload.placement_reading_score;
            updateData.placement_4skills_speaking_score = placementPayload.placement_speaking_score;
            updateData.placement_4skills_writing_score = placementPayload.placement_writing_score;
          } else {
            updateData.placement_2skills_test_score = placementPayload.placement_test_score;
            updateData.placement_2skills_listening_score = placementPayload.placement_listening_score;
            updateData.placement_2skills_reading_score = placementPayload.placement_reading_score;
          }

          await this.profileService.updateProfile(userId, updateData);
        }

        await this.achievementService.checkAndUnlockAchievements(userId);
        await this.idempotencyService.markSuccess(`user_queue:${eventKey}`);
      } catch (err: unknown) {
        await this.idempotencyService.unlock(`user_queue:${eventKey}`);
        const msg = (err as Error)?.message || 'Lỗi không xác định';
        this.logger.error(`Error processing user_queue: ${msg}`);
        throw err;
      }
    });

    await this.rabbitMQService.consume<UserXpQueueData>('user_xp_queue', async (data) => {
      if (!data || !data.user_id || !data.xp_gained) return;
      const xpKey = data.event_id || `xp:${data.user_id}:${data.source_id || data.description || 'single'}`;
      const isAllowed = await this.idempotencyService.checkAndLock(`user_xp_queue:${xpKey}`);
      if (!isAllowed) {
        this.logger.warn(`[User XP Queue] Bỏ qua sự kiện cộng XP trùng lặp: [${xpKey}]`);
        return;
      }

      try {
        await this.gamificationService.addXp(data.user_id, data.xp_gained, XpSourceType.PRACTICE_COMPLETE, data.source_id, data.description);
        await this.idempotencyService.markSuccess(`user_xp_queue:${xpKey}`);
      } catch (err: unknown) {
        await this.idempotencyService.unlock(`user_xp_queue:${xpKey}`);
        const msg = (err as Error)?.message || 'Lỗi không xác định';
        this.logger.error(`Error processing user_xp_queue: ${msg}`);
        throw err;
      }
    });
  }

  getHello(): string {
    return 'User Service Running with Complete Subscriptions, Gamification, and AI Quota Sync!';
  }

  createProfile(dto: CreateUserProfileDto) {
    return this.profileService.createProfile(dto);
  }

  getProfile(userId: string, userEmail?: string) {
    return this.profileService.getProfile(userId, userEmail);
  }

  updateProfile(userId: string, dto: UpdateUserProfileDto) {
    return this.profileService.updateProfile(userId, dto);
  }

  getSettings(userId: string) {
    return this.profileService.getSettings(userId);
  }

  updateSettings(userId: string, dto: UpdateUserSettingsDto) {
    return this.profileService.updateSettings(userId, dto);
  }

  updateUserAccountStatus(userId: string, status: string, reason?: string) {
    return this.profileService.updateUserAccountStatus(userId, status, reason);
  }

  getAdminSystemAnalytics() {
    return this.profileService.getAdminSystemAnalytics();
  }

  getAllUsers(query: {
    page?: number;
    limit?: number;
    search?: string;
    role?: string;
    staffOnly?: string | boolean;
    status?: string;
    plan?: string;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  }) {
    return this.profileService.getAllUsers(query);
  }

  getGamification(userId: string) {
    return this.gamificationService.getGamification(userId);
  }

  addXp(
    userId: string,
    amount: number,
    source: XpSourceType = XpSourceType.PRACTICE_COMPLETE,
    sourceId?: string,
    description?: string,
  ) {
    return this.gamificationService.addXp(userId, amount, source, sourceId, description);
  }

  getLeaderboard(period: 'all' | 'weekly' | 'monthly' | 'streak' | 'study_time' = 'weekly', limit: number = 20) {
    return this.gamificationService.getLeaderboard(period, limit);
  }

  getXpLogs(userId: string, limit: number = 30) {
    return this.gamificationService.getXpLogs(userId, limit);
  }

  getDailyActivities(userId: string, days: number = 30) {
    return this.gamificationService.getDailyActivities(userId, days);
  }

  setDailyGoal(userId: string, dto: SetDailyGoalDto) {
    return this.gamificationService.setDailyGoal(userId, dto);
  }

  getDailyGoals(userId: string, date?: string) {
    return this.gamificationService.getDailyGoals(userId, date);
  }

  useStreakFreeze(userId: string) {
    return this.gamificationService.useStreakFreeze(userId);
  }

  createAchievement(dto: CreateAchievementDto) {
    return this.achievementService.createAchievement(dto);
  }

  getAllAchievements(userId?: string) {
    return this.achievementService.getAllAchievements(userId);
  }

  claimAchievementReward(userId: string, achievementId: string) {
    return this.achievementService.claimAchievementReward(userId, achievementId);
  }

  createSubscriptionPlan(dto: CreateSubscriptionPlanDto) {
    return this.subscriptionService.createSubscriptionPlan(dto);
  }

  updateSubscriptionPlan(id: string, dto: UpdateSubscriptionPlanDto) {
    return this.subscriptionService.updateSubscriptionPlan(id, dto);
  }

  getAllSubscriptionPlans() {
    return this.subscriptionService.getAllSubscriptionPlans();
  }

  getSubscriptionPlanBySlug(slug: string) {
    return this.subscriptionService.getSubscriptionPlanBySlug(slug);
  }

  subscribePlan(userId: string, dto: SubscribePlanDto) {
    return this.subscriptionService.subscribePlan(userId, dto);
  }

  createPaymentOrder(userId: string, dto: CreatePaymentOrderDto) {
    return this.subscriptionService.createPaymentOrder(userId, dto);
  }

  getAllOrders(query: { page?: number; limit?: number; status?: string; search?: string }) {
    return this.subscriptionService.getAllOrders(query);
  }

  getPaymentOrderStatus(orderCode: string) {
    return this.subscriptionService.getPaymentOrderStatus(orderCode);
  }

  simulatePaymentOrder(orderCode: string, amount?: number) {
    return this.subscriptionService.simulatePaymentOrder(orderCode, amount);
  }

  handleSePayWebhook(authHeader: string | undefined, payload: SePayWebhookDto) {
    return this.subscriptionService.handleSePayWebhook(authHeader, payload);
  }

  getUserSubscription(userId: string) {
    return this.subscriptionService.getUserSubscription(userId);
  }

  cancelUserSubscription(userId: string, dto: CancelSubscriptionDto) {
    return this.subscriptionService.cancelUserSubscription(userId, dto);
  }

  adminSetUserPlan(userId: string, planSlug: string, adminId?: string) {
    return this.subscriptionService.adminSetUserPlan(userId, planSlug, adminId);
  }

  getSubscriptionHistory(userId: string) {
    return this.subscriptionService.getSubscriptionHistory(userId);
  }

  createUserNote(userId: string, dto: CreateUserNoteDto) {
    return this.noteService.createUserNote(userId, dto);
  }

  getUserNotes(userId: string, targetType?: string, targetId?: string) {
    return this.noteService.getUserNotes(userId, targetType, targetId);
  }

  updateUserNote(userId: string, noteId: string, dto: UpdateUserNoteDto) {
    return this.noteService.updateUserNote(userId, noteId, dto);
  }

  deleteUserNote(userId: string, noteId: string) {
    return this.noteService.deleteUserNote(userId, noteId);
  }

  trackBehavior(userId: string, dto: TrackBehaviorDto, ip?: string, userAgent?: string) {
    return this.noteService.trackBehavior(userId, dto, ip, userAgent);
  }

  getSupportFaqVotes(userId?: string) {
    return this.supportFaqVoteService.getFaqVoteSummaries(userId);
  }

  voteSupportFaq(userId: string, faqId: string, dto: VoteSupportFaqDto) {
    return this.supportFaqVoteService.toggleFaqVote(userId, faqId, dto.vote_type);
  }

  getPublicProfilesByIds(userIds: string[]) {
    return this.profileService.getPublicProfilesByIds(userIds);
  }

  async resetUserData(userId: string) {
    await Promise.all([
      this.profileService.resetUserProfile(userId),
      this.subscriptionService.resetUserSubscriptions(userId),
      this.subscriptionService.resetUserOrders(userId),
      this.gamificationService.resetUserGamification(userId),
      this.achievementService.resetUserAchievements(userId),
      this.noteService.resetUserNotesAndBehavior(userId),
    ]);
    return { success: true, message: 'Đã đặt lại dữ liệu người dùng thành công' };
  }
}
