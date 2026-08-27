import { BadRequestException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { OutboxService, RabbitMQService, ValidateObjectId } from '@libs/common/src';

// Schemas
import { UserProfile, UserProfileModel } from '@apps/user-service/src/schemas/user-profile.schema';
import { UserGamification, UserGamificationModel } from '@apps/user-service/src/schemas/user-gamification.schema';
import { UserSetting, UserSettingModel } from '@apps/user-service/src/schemas/user-setting.schema';
import { UserBehaviorTracking, UserBehaviorTrackingModel } from '@apps/user-service/src/schemas/user-behavior-tracking.schema';
import { UserXpLog, UserXpLogModel, XpSourceType } from '@apps/user-service/src/schemas/user-xp-log.schema';
import { UserDailyActivity, UserDailyActivityModel } from '@apps/user-service/src/schemas/user-daily-activity.schema';
import { UserDailyGoal, UserDailyGoalModel } from '@apps/user-service/src/schemas/user-daily-goal.schema';
import { Achievement, AchievementModel } from '@apps/user-service/src/schemas/achievement.schema';
import { UserAchievement, UserAchievementModel } from '@apps/user-service/src/schemas/user-achievement.schema';
import { SubscriptionPlan, SubscriptionPlanModel } from '@apps/user-service/src/schemas/subscription-plan.schema';
import { UserSubscription, UserSubscriptionModel } from '@apps/user-service/src/schemas/user-subscription.schema';
import { SubscriptionHistory, SubscriptionHistoryModel } from '@apps/user-service/src/schemas/subscription-history.schema';
import { SubscriptionEvent, SubscriptionEventModel } from '@apps/user-service/src/schemas/subscription-event.schema';
import { UserNote, UserNoteModel } from '@apps/user-service/src/schemas/user-note.schema';

// DTOs
import { CreateUserProfileDto } from '@apps/user-service/src/dto/create-user-profile.dto';
import { UpdateUserProfileDto } from '@apps/user-service/src/dto/update-user-profile.dto';
import { UpdateUserSettingsDto } from '@apps/user-service/src/dto/update-user-settings.dto';
import { TrackBehaviorDto } from '@apps/user-service/src/dto/track-behavior.dto';
import { CreateAchievementDto } from '@apps/user-service/src/dto/create-achievement.dto';
import { CreateSubscriptionPlanDto } from '@apps/user-service/src/dto/subscription-plan.dto';
import { CancelSubscriptionDto, SubscribePlanDto } from '@apps/user-service/src/dto/user-subscription.dto';
import { SetDailyGoalDto } from '@apps/user-service/src/dto/user-daily-goal.dto';
import { CreateUserNoteDto, UpdateUserNoteDto } from '@apps/user-service/src/dto/user-note.dto';

interface UserProfileQueueData {
  user_id: string;
  email: string;
  full_name: string;
}

interface UserLearningActivityQueueData {
  user_id: string;
  xp_earned?: number;
  event?: string;
  session_id?: string;
  exercise_id?: string;
  lesson_id?: string;
  duration_seconds?: number;
}

interface UserXpQueueData {
  user_id: string;
  xp_gained: number;
  source_id?: string;
  description?: string;
}

@Injectable()
export class UserServiceService implements OnModuleInit {
  private readonly logger = new Logger(UserServiceService.name);

  constructor(
    @InjectModel(UserProfile.name) private readonly userProfileModel: UserProfileModel,
    @InjectModel(UserGamification.name) private readonly userGamificationModel: UserGamificationModel,
    @InjectModel(UserSetting.name) private readonly userSettingModel: UserSettingModel,
    @InjectModel(UserBehaviorTracking.name) private readonly behaviorModel: UserBehaviorTrackingModel,
    @InjectModel(UserXpLog.name) private readonly xpLogModel: UserXpLogModel,
    @InjectModel(UserDailyActivity.name) private readonly dailyActivityModel: UserDailyActivityModel,
    @InjectModel(UserDailyGoal.name) private readonly dailyGoalModel: UserDailyGoalModel,
    @InjectModel(Achievement.name) private readonly achievementModel: AchievementModel,
    @InjectModel(UserAchievement.name) private readonly userAchievementModel: UserAchievementModel,
    @InjectModel(SubscriptionPlan.name) private readonly planModel: SubscriptionPlanModel,
    @InjectModel(UserSubscription.name) private readonly subscriptionModel: UserSubscriptionModel,
    @InjectModel(SubscriptionHistory.name) private readonly subscriptionHistoryModel: SubscriptionHistoryModel,
    @InjectModel(SubscriptionEvent.name) private readonly subscriptionEventModel: SubscriptionEventModel,
    @InjectModel(UserNote.name) private readonly noteModel: UserNoteModel,
    private readonly rabbitMQService: RabbitMQService,
    private readonly outboxService: OutboxService,
  ) {}

  async onModuleInit() {
    this.listenToUserQueues();
    await this.seedDefaultPlans();
  }

  private async listenToUserQueues() {

    // 1. Profile Creation Sync from Auth Service
    await this.rabbitMQService.consume<UserProfileQueueData>('user_profile_queue', async (data) => {
      if (data && data.user_id && data.email && data.full_name) {
        try {
          await this.createProfile({
            user_id: data.user_id,
            email: data.email,
            full_name: data.full_name,
          });
        } catch (err: unknown) {
          const msg = (err as Error)?.message || 'Lỗi không xác định';
          this.logger.error(`Error processing user_profile_queue: ${msg}`);
        }
      }
    });

    // 2. Global Event Listener for Learning Activities (Practice, Course, Exam)
    await this.rabbitMQService.consume<UserLearningActivityQueueData>('user_queue', async (data) => {
      if (!data || !data.user_id) return;
      try {
        const userId = data.user_id;
        const xp = data.xp_earned;
        const event = data.event ? data.event : 'PRACTICE_COMPLETED';

        this.logger.log(`📥 Nhận sự kiện [${event}] cho User: ${userId}, XP: +${xp}`);

        if (xp > 0) {
          let sourceType = XpSourceType.PRACTICE_COMPLETE;
          if (event === 'LESSON_COMPLETED') sourceType = XpSourceType.LESSON_COMPLETE;
          else if (event === 'TOEIC_ATTEMPT_SUBMITTED') sourceType = XpSourceType.EXAM_PASS;

          const sourceId = data.session_id ? data.session_id : (data.exercise_id ? data.exercise_id : (data.lesson_id ? data.lesson_id : ''));
          await this.addXp(userId, xp, sourceType, sourceId, `Hoàn thành ${event}`);
        }

        // Cập nhật Streak và hoạt động trong ngày
        await this.updateStreak(userId);
        await this.recordDailyActivity(userId, {
          xpEarned: xp,
          minutesSpent: data.duration_seconds ? Math.round(data.duration_seconds / 60) : 5,
          practicesCompleted: event.includes('PRACTICE') || event.includes('LISTENING') || event.includes('SPEAKING') || event.includes('WRITING') ? 1 : 0,
          lessonsCompleted: event === 'LESSON_COMPLETED' ? 1 : 0,
          examsCompleted: event === 'TOEIC_ATTEMPT_SUBMITTED' ? 1 : 0,
        });

        // Kiểm tra mở khóa thành tựu
        await this.checkAndUnlockAchievements(userId);
      } catch (err: unknown) {
        const msg = (err as Error)?.message || 'Lỗi không xác định';
        this.logger.error(`Error processing user_queue: ${msg}`);
      }
    });

    // 3. Fallback XP queue
    await this.rabbitMQService.consume<UserXpQueueData>('user_xp_queue', async (data) => {
      if (data && data.user_id && data.xp_gained) {
        try {
          await this.addXp(data.user_id, data.xp_gained, XpSourceType.PRACTICE_COMPLETE, data.source_id, data.description);
        } catch {}
      }
    });
  }


  getHello(): string {
    return 'User Service Running with Complete Subscriptions, Gamification, and AI Quota Sync!';
  }

  // =========================================================================
  // 1. USER PROFILE & SETTINGS
  // =========================================================================

  async createProfile(dto: CreateUserProfileDto) {
    const { user_id, email, full_name } = dto;
    const existing = await this.userProfileModel.findOne({ user_id });

    if (existing) {
      let isChanged = false;
      if (email && existing.email !== email) {
        existing.email = email;
        isChanged = true;
      }
      if (full_name && existing.full_name !== full_name) {
        existing.full_name = full_name;
        isChanged = true;
      }
      if (isChanged) {
        await existing.save();
        this.logger.log(`🔄 Đã đồng bộ thông tin chính xác từ Auth sang User Profile: [${user_id}] - [${full_name}]`);
      }
      return existing;
    }

    const profile = await this.userProfileModel.create({
      user_id,
      email,
      full_name,
      is_premium: false,
      current_plan_slug: 'free',
    });

    await Promise.all([
      this.userGamificationModel.findOneAndUpdate(
        { user_id },
        {
          $setOnInsert: {
            user_id,
            total_xp: 0,
            weekly_xp: 0,
            monthly_xp: 0,
            level: 1,
            current_streak: 0,
            longest_streak: 0,
            streak_freezes_left: 2,
            gems: 50,
            league: 'BRONZE',
          },
        },
        { upsert: true, new: true },
      ),
      this.userSettingModel.findOneAndUpdate(
        { user_id },
        { $setOnInsert: { user_id } },
        { upsert: true, new: true },
      ),
    ]);

    this.logger.log(`👤 Đã tạo hồ sơ cho user: [${user_id}] - [${email}]`);
    return profile;
  }

  @ValidateObjectId()
  async getProfile(userId: string, userEmail?: string) {
    const [foundProfile, foundGamification, foundSettings, subscription] = await Promise.all([
      this.userProfileModel.findOne({ user_id: userId }),
      this.userGamificationModel.findOne({ user_id: userId }),
      this.userSettingModel.findOne({ user_id: userId }),
      this.subscriptionModel.findOne({ user_id: userId, status: 'ACTIVE' }),
    ]);

    let profile = foundProfile;
    if (!profile) {
      this.logger.warn(`[Self-Healing] 🛡️ Phát hiện thiếu Profile cho [${userId}] -> Đang tự động tạo bù ngay lập tức!`);
      profile = await this.createProfile({
        user_id: userId,
        email: userEmail ? userEmail : `${userId}@lingosphere.local`,
        full_name: userEmail ? userEmail.split('@')[0] : 'Học Viên Mới',
      });
    }

    let gamification = foundGamification;
    if (!gamification) {
      gamification = await this.userGamificationModel.create({
        user_id: userId,
        total_xp: 0,
        weekly_xp: 0,
        monthly_xp: 0,
        level: 1,
        current_streak: 0,
        longest_streak: 0,
        streak_freezes_left: 2,
        gems: 50,
        league: 'BRONZE',
      });
    }

    let settings = foundSettings;
    if (!settings) {
      settings = await this.userSettingModel.create({ user_id: userId });
    }

    return {
      profile,
      gamification,
      settings,
      subscription,
    };
  }

  @ValidateObjectId()
  async updateProfile(userId: string, dto: UpdateUserProfileDto) {
    const { full_name, avatar_url, phone_number, gender, date_of_birth, target_toeic_score, learning_goal_minutes_per_day, bio } = dto;
    return this.userProfileModel.findOneAndUpdate(
      { user_id: userId },
      {
        $set: {
          full_name,
          avatar_url,
          phone_number,
          gender,
          date_of_birth,
          target_toeic_score,
          learning_goal_minutes_per_day,
          bio,
        },
      },
      { new: true, upsert: true },
    );
  }

  @ValidateObjectId()
  async getSettings(userId: string) {
    let settings = await this.userSettingModel.findOne({ user_id: userId });
    if (!settings) {
      settings = await this.userSettingModel.create({ user_id: userId });
    }
    return settings;
  }

  @ValidateObjectId()
  async updateSettings(userId: string, dto: UpdateUserSettingsDto) {
    const { reminder_time, is_email_notification_enabled, is_push_notification_enabled, sound_effects_enabled, dark_mode_enabled } = dto;
    return this.userSettingModel.findOneAndUpdate(
      { user_id: userId },
      {
        $set: {
          reminder_time,
          is_email_notification_enabled,
          is_push_notification_enabled,
          sound_effects_enabled,
          dark_mode_enabled,
        },
      },
      { new: true, upsert: true },
    );
  }

  // =========================================================================
  // 2. GAMIFICATION (XP, LEVEL, STREAKS, LEADERBOARDS)
  // =========================================================================

  @ValidateObjectId()
  async getGamification(userId: string) {
    let gamification = await this.userGamificationModel.findOne({ user_id: userId });
    if (!gamification) {
      gamification = await this.userGamificationModel.create({
        user_id: userId,
        total_xp: 0,
        weekly_xp: 0,
        monthly_xp: 0,
        level: 1,
        current_streak: 0,
        longest_streak: 0,
        streak_freezes_left: 2,
        gems: 50,
        league: 'BRONZE',
      });
    }
    return gamification;
  }

  @ValidateObjectId()
  async addXp(
    userId: string,
    amount: number,
    source: XpSourceType = XpSourceType.PRACTICE_COMPLETE,
    sourceId?: string,
    description?: string,
  ) {
    let gamification = await this.userGamificationModel.findOne({ user_id: userId });
    if (!gamification) {
      gamification = await this.userGamificationModel.create({
        user_id: userId,
        total_xp: 0,
        weekly_xp: 0,
        monthly_xp: 0,
        level: 1,
        current_streak: 0,
        longest_streak: 0,
        streak_freezes_left: 2,
        gems: 50,
        league: 'BRONZE',
      });
    }

    const newTotalXp = gamification.total_xp + amount;
    const newWeeklyXp = (gamification.weekly_xp !== undefined ? gamification.weekly_xp : 0) + amount;
    const newMonthlyXp = (gamification.monthly_xp !== undefined ? gamification.monthly_xp : 0) + amount;
    const newLevel = Math.floor(newTotalXp / 100) + 1;

    gamification.total_xp = newTotalXp;
    gamification.weekly_xp = newWeeklyXp;
    gamification.monthly_xp = newMonthlyXp;
    gamification.level = newLevel;
    gamification.last_active_date = new Date();
    await gamification.save();

    // Ghi nhật ký biến động XP
    await this.xpLogModel.create({
      user_id: userId,
      amount: amount,
      source: source,
      source_id: sourceId,
      description: description ? description : `Nhận ${amount} XP từ ${source}`,
      balance_after: newTotalXp,
    });

    return gamification;
  }

  async updateStreak(userId: string) {
    const today = new Date().toISOString().split('T')[0];
    const gamification = await this.getGamification(userId);

    if (gamification.last_streak_date === today) {
      return gamification;
    }

    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    if (gamification.last_streak_date === yesterday) {
      gamification.current_streak += 1;
      if (gamification.current_streak > gamification.longest_streak) {
        gamification.longest_streak = gamification.current_streak;
      }
    } else if (!gamification.last_streak_date) {
      gamification.current_streak = 1;
      gamification.longest_streak = 1;
    } else {
      if (gamification.streak_freezes_left > 0) {
        gamification.streak_freezes_left -= 1;
        gamification.current_streak += 1;
        this.logger.log(`🛡️ User ${userId} đã kích hoạt Streak Freeze để cứu chuỗi Streak!`);
      } else {
        gamification.current_streak = 1;
      }
    }

    gamification.last_streak_date = today;
    await gamification.save();
    return gamification;
  }

  async useStreakFreeze(userId: string) {
    const gamification = await this.getGamification(userId);
    if (gamification.gems < 50) {
      throw new BadRequestException('Bạn không đủ Gems để mua Streak Freeze (cần 50 Gems)');
    }

    gamification.gems -= 50;
    gamification.streak_freezes_left += 1;
    await gamification.save();
    return gamification;
  }

  async getLeaderboard(period: 'all' | 'weekly' | 'monthly' = 'weekly', limit: number = 20) {
    const sortField = period === 'all' ? 'total_xp' : period === 'monthly' ? 'monthly_xp' : 'weekly_xp';
    const topGamers = await this.userGamificationModel
      .find()
      .sort({ [sortField]: -1 })
      .limit(limit)
      .exec();

    const result = [];
    for (let i = 0; i < topGamers.length; i++) {
      const g = topGamers[i];
      const profile = await this.userProfileModel.findOne({ user_id: g.user_id });
      result.push({
        rank: i + 1,
        user_id: g.user_id,
        full_name: profile?.full_name ? profile.full_name : 'Học viên ẩn danh',
        avatar_url: profile?.avatar_url,
        xp: g[sortField] !== undefined ? g[sortField] : 0,
        level: g.level,
        current_streak: g.current_streak,
        league: g.league,
      });
    }

    return result;
  }

  @ValidateObjectId()
  async getXpLogs(userId: string, limit: number = 30) {
    return this.xpLogModel.find({ user_id: userId }).sort({ created_at: -1 }).limit(limit).exec();
  }

  // =========================================================================
  // 3. DAILY ACTIVITIES & DAILY GOALS
  // =========================================================================

  async recordDailyActivity(
    userId: string,
    data: {
      xpEarned?: number;
      minutesSpent?: number;
      practicesCompleted?: number;
      lessonsCompleted?: number;
      examsCompleted?: number;
      vocabReviewed?: number;
    },
  ) {
    const today = new Date().toISOString().split('T')[0];

    const updated = await this.dailyActivityModel.findOneAndUpdate(
      { user_id: userId, activity_date: today },
      {
        $inc: {
          xp_gained: data.xpEarned,
          minutes_spent: data.minutesSpent,
          practice_questions_count: data.practicesCompleted,
          lessons_completed_count: data.lessonsCompleted,
          exams_completed_count: data.examsCompleted,
          vocabulary_reviewed_count: data.vocabReviewed,
        },
        $set: { streak_updated: true },
      },
      { upsert: true, new: true },
    );

    // Cập nhật tiến độ daily goals nếu có
    await this.updateDailyGoalProgress(userId, today, data);

    return updated;
  }

  @ValidateObjectId()
  async getDailyActivities(userId: string, days: number = 30) {
    return this.dailyActivityModel.find({ user_id: userId }).sort({ activity_date: -1 }).limit(days).exec();
  }

  async setDailyGoal(userId: string, dto: SetDailyGoalDto) {
    const { date, goal_type, target_value } = dto;
    const targetDate = date ? date : new Date().toISOString().split('T')[0];
    return this.dailyGoalModel.findOneAndUpdate(
      { user_id: userId, date: targetDate, goal_type },
      {
        $set: {
          target_value,
        },
      },
      { upsert: true, new: true },
    );
  }

  async getDailyGoals(userId: string, date?: string) {
    const targetDate = date ? date : new Date().toISOString().split('T')[0];
    return this.dailyGoalModel.find({ user_id: userId, date: targetDate }).exec();
  }

  private async updateDailyGoalProgress(
    userId: string,
    date: string,
    data: { xpEarned?: number; minutesSpent?: number; practicesCompleted?: number },
  ) {
    const goals = await this.dailyGoalModel.find({ user_id: userId, date }).exec();
    for (const goal of goals) {
      let increment = 0;
      if (goal.goal_type === 'XP') increment = data.xpEarned || 0;
      else if (goal.goal_type === 'TIME') increment = data.minutesSpent || 0;
      else if (goal.goal_type === 'PRACTICE') increment = data.practicesCompleted || 0;

      if (increment > 0) {
        const newVal = goal.current_value + increment;
        const percent = Math.min(100, Math.round((newVal / goal.target_value) * 100));
        goal.current_value = newVal;
        goal.progress_percent = percent;
        if (percent >= 100 && goal.status !== 'COMPLETED') {
          goal.status = 'COMPLETED';
          goal.completed_at = new Date();
        }
        await goal.save();
      }
    }
  }

  async createAchievement(dto: CreateAchievementDto) {
    const { code, name_en, name_vi, description_en, description_vi, icon_url, badge_color, achievement_type, rarity, xp_reward, gem_reward, display_order, criteria } = dto;
    return this.achievementModel.create({
      code,
      name_en,
      name_vi,
      description_en,
      description_vi,
      icon_url,
      badge_color,
      achievement_type,
      rarity: rarity ? rarity : 'COMMON',
      xp_reward: xp_reward,
      gem_reward: gem_reward,
      display_order: display_order,
      criteria,
      is_active: true,
    });
  }

  async getAllAchievements(userId?: string) {
    const all = await this.achievementModel.find({ is_active: true }).sort({ display_order: 1 }).exec();
    if (!userId) return all;

    const userAchievements = await this.userAchievementModel.find({ user_id: userId }).exec();
    const userMap = new Map(userAchievements.map((ua) => [ua.achievement_id.toString(), ua]));

    return all.map((ach) => {
      const userAch = userMap.get(ach._id.toString());
      return {
        ...ach.toObject(),
        progress_current: userAch?.progress_current || 0,
        progress_target: ach.criteria?.value || 1,
        progress_percent: userAch?.progress_percent || 0,
        status: userAch?.status || 'IN_PROGRESS',
        is_claimed: userAch?.is_claimed || false,
        unlocked_at: userAch?.unlocked_at,
      };
    });
  }

  async checkAndUnlockAchievements(userId: string) {
    const gamification = await this.getGamification(userId);
    const achievements = await this.achievementModel.find({ is_active: true }).exec();

    for (const ach of achievements) {
      let progress = 0;
      const target = ach.criteria?.value || 1;
      if (ach.achievement_type === 'STREAK') progress = gamification.current_streak;
      else if (ach.achievement_type === 'SCORE' || ach.achievement_type === 'MASTERY') progress = gamification.total_xp;

      const percent = Math.min(100, Math.round((progress / target) * 100));
      const isUnlocked = progress >= target;

      let userAch = await this.userAchievementModel.findOne({ user_id: userId, achievement_id: ach._id });
      if (!userAch) {
        await this.userAchievementModel.create({
          user_id: userId,
          achievement_id: ach._id,
          progress_current: progress,
          progress_target: target,
          progress_percent: percent,
          status: isUnlocked ? 'UNLOCKED' : 'IN_PROGRESS',
          unlocked_at: isUnlocked ? new Date() : undefined,
        });
      } else if (userAch.status !== 'UNLOCKED' && isUnlocked) {
        userAch.progress_current = progress;
        userAch.progress_percent = 100;
        userAch.status = 'UNLOCKED';
        userAch.unlocked_at = new Date();
        await userAch.save();
        const achName = ach.name_vi ? ach.name_vi : ach.name_en;
        this.logger.log(`🏆 Chúc mừng User ${userId} đã mở khóa danh hiệu: [${achName}]!`);
      }
    }
  }

  @ValidateObjectId()
  async claimAchievementReward(userId: string, achievementId: string) {
    const userAch = await this.userAchievementModel.findOne({ user_id: userId, achievement_id: achievementId });
    if (!userAch || userAch.status !== 'UNLOCKED') {
      throw new BadRequestException('Bạn chưa mở khóa danh hiệu này');
    }
    if (userAch.is_claimed) {
      throw new BadRequestException('Bạn đã nhận phần thưởng của danh hiệu này rồi');
    }

    const ach = await this.achievementModel.findById(achievementId);
    if (!ach) throw new NotFoundException('Không tìm thấy danh hiệu');

    userAch.is_claimed = true;
    userAch.claimed_at = new Date();
    userAch.xp_earned = ach.xp_reward;
    userAch.gems_earned = ach.gem_reward;
    await userAch.save();

    if (ach.xp_reward > 0) {
      await this.addXp(userId, ach.xp_reward, XpSourceType.ACHIEVEMENT, achievementId, `Thưởng danh hiệu: ${ach.name_vi}`);
    }
    if (ach.gem_reward > 0) {
      await this.userGamificationModel.findOneAndUpdate(
        { user_id: userId },
        { $inc: { gems: ach.gem_reward } },
      );
    }

    return {
      message: `Đã nhận thành công +${ach.xp_reward} XP và +${ach.gem_reward} Gems!`,
      reward_xp: ach.xp_reward,
      reward_gems: ach.gem_reward,
    };
  }

  // =========================================================================
  // 5. SUBSCRIPTION PLANS & USER SUBSCRIPTIONS (BILLING & AI QUOTAS)
  // =========================================================================

  async seedDefaultPlans() {
    const count = await this.planModel.countDocuments();
    if (count === 0) {
      this.logger.log('🌱 Khởi tạo 4 gói Subscription mặc định (Free, Basic, Premium, Premium Plus)...');
      await this.planModel.create([
        {
          name_en: 'Free',
          name_vi: 'Miễn Phí',
          slug: 'free',
          plan_type: 'FREE',
          tier: 0,
          price_monthly: 0,
          price_yearly: 0,
          ai_evaluation_quota_monthly: 3,
          ai_translation_quota_monthly: 20,
          ai_chat_quota_monthly: 10,
          is_premium: false,
          has_full_toeic_access: false,
          has_full_grammar_access: false,
          is_active: true,
        },
        {
          name_en: 'Basic',
          name_vi: 'Cơ Bản',
          slug: 'basic',
          plan_type: 'BASIC',
          tier: 1,
          price_monthly: 99000,
          price_yearly: 890000,
          ai_evaluation_quota_monthly: 20,
          ai_translation_quota_monthly: 100,
          ai_chat_quota_monthly: 50,
          is_premium: true,
          has_full_toeic_access: true,
          has_full_grammar_access: true,
          is_active: true,
        },
        {
          name_en: 'Premium',
          name_vi: 'Cao Cấp',
          slug: 'premium',
          plan_type: 'PREMIUM',
          tier: 2,
          price_monthly: 199000,
          price_yearly: 1790000,
          ai_evaluation_quota_monthly: 100,
          ai_translation_quota_monthly: 500,
          ai_chat_quota_monthly: 200,
          is_premium: true,
          has_ai_evaluation: true,
          has_ai_translation: true,
          has_ai_chat: true,
          has_ai_tutor: true,
          has_full_toeic_access: true,
          has_full_grammar_access: true,
          has_priority_support: true,
          is_active: true,
          is_featured: true,
        },
        {
          name_en: 'Premium Plus',
          name_vi: 'Vô Hạn (Premium Plus)',
          slug: 'premium_plus',
          plan_type: 'PREMIUM_PLUS',
          tier: 3,
          price_monthly: 299000,
          price_yearly: 2690000,
          ai_evaluation_unlimited: true,
          ai_translation_unlimited: true,
          ai_chat_unlimited: true,
          is_premium: true,
          has_ai_evaluation: true,
          has_ai_translation: true,
          has_ai_chat: true,
          has_ai_tutor: true,
          has_ai_rag: true,
          has_full_toeic_access: true,
          has_full_grammar_access: true,
          has_priority_support: true,
          has_ad_free: true,
          is_active: true,
        },
      ]);
    }
  }

  async createSubscriptionPlan(dto: CreateSubscriptionPlanDto) {
    const {
      name_en,
      name_vi,
      slug,
      plan_type,
      tier,
      price_monthly,
      price_yearly,
      ai_evaluation_quota_monthly,
      ai_evaluation_unlimited,
      ai_translation_quota_monthly,
      ai_translation_unlimited,
      ai_chat_quota_monthly,
      ai_chat_unlimited,
      is_premium,
      has_full_toeic_access,
      has_full_grammar_access,
    } = dto;

    return this.planModel.create({
      name_en,
      name_vi,
      slug,
      plan_type,
      tier: tier !== undefined ? tier : 1,
      price_monthly: price_monthly,
      price_yearly: price_yearly,
      ai_evaluation_quota_monthly: ai_evaluation_quota_monthly !== undefined ? ai_evaluation_quota_monthly : 10,
      ai_evaluation_unlimited: ai_evaluation_unlimited,
      ai_translation_quota_monthly: ai_translation_quota_monthly !== undefined ? ai_translation_quota_monthly : 50,
      ai_translation_unlimited: ai_translation_unlimited,
      ai_chat_quota_monthly: ai_chat_quota_monthly !== undefined ? ai_chat_quota_monthly : 20,
      ai_chat_unlimited: ai_chat_unlimited,
      is_premium: is_premium,
      has_full_toeic_access: has_full_toeic_access,
      has_full_grammar_access: has_full_grammar_access,
      is_active: true,
    });
  }

  async getAllSubscriptionPlans() {
    return this.planModel.find({ is_active: true }).sort({ tier: 1 }).exec();
  }

  async getSubscriptionPlanBySlug(slug: string) {
    const plan = await this.planModel.findOne({ slug });
    if (!plan) throw new NotFoundException(`Không tìm thấy gói dịch vụ ${slug}`);
    return plan;
  }

  async subscribePlan(userId: string, dto: SubscribePlanDto) {
    const { plan_slug, billing_cycle, payment_method, payment_id } = dto;
    const plan = await this.planModel.findOne({ slug: plan_slug.toLowerCase(), is_active: true });
    if (!plan) throw new NotFoundException('Không tìm thấy gói Subscription hợp lệ');

    const isYearly = billing_cycle === 'YEARLY';
    const price = isYearly ? plan.price_yearly : plan.price_monthly;
    const durationDays = isYearly ? 365 : 30;
    const expiresAt = new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000);

    const quotaSnapshot = {
      plan_slug: plan.slug,
      plan_name: plan.name_vi,
      tier: plan.tier,
      ai_evaluation_quota_monthly: plan.ai_evaluation_quota_monthly,
      ai_evaluation_unlimited: plan.ai_evaluation_unlimited,
      ai_translation_quota_monthly: plan.ai_translation_quota_monthly,
      ai_translation_unlimited: plan.ai_translation_unlimited,
      ai_chat_quota_monthly: plan.ai_chat_quota_monthly,
      ai_chat_unlimited: plan.ai_chat_unlimited,
      has_full_toeic_access: plan.has_full_toeic_access,
    };

    const subscription = await this.subscriptionModel.findOneAndUpdate(
      { user_id: userId },
      {
        $set: {
          plan_id: plan._id,
          billing_cycle,
          price_paid: price,
          status: 'ACTIVE',
          started_at: new Date(),
          expires_at: expiresAt,
          auto_renew: true,
          payment_method: payment_method ? payment_method : 'VNPAY',
          payment_id: payment_id ? payment_id : `PAY_${Date.now()}`,
          ai_evaluation_quota_period: plan.ai_evaluation_quota_monthly,
          ai_evaluation_unlimited: plan.ai_evaluation_unlimited,
          ai_translation_quota_period: plan.ai_translation_quota_monthly,
          ai_translation_unlimited: plan.ai_translation_unlimited,
          ai_chat_quota_period: plan.ai_chat_quota_monthly,
          ai_chat_unlimited: plan.ai_chat_unlimited,
          quota_snapshot: quotaSnapshot,
        },
      },
      { upsert: true, new: true },
    );

    await this.userProfileModel.findOneAndUpdate(
      { user_id: userId },
      {
        $set: {
          is_premium: plan.is_premium,
          current_subscription_id: subscription._id.toString(),
          current_plan_slug: plan.slug,
        },
      },
    );

    await this.subscriptionHistoryModel.create({
      user_id: userId,
      subscription_id: subscription._id,
      action_type: 'START',
      to_plan_id: plan._id.toString(),
      to_plan_type: plan.plan_type,
      price_paid: price,
      billing_cycle,
      quota_after: quotaSnapshot,
      payment_id,
      payment_status: 'PAID',
    });

    const event = await this.subscriptionEventModel.create({
      user_id: userId,
      subscription_id: subscription._id.toString(),
      event_type: 'CREATED',
      plan_id: plan._id.toString(),
      plan_slug: plan.slug,
      plan_type: plan.plan_type,
      is_premium: plan.is_premium,
      ai_quotas_snapshot: quotaSnapshot,
      effective_at: new Date(),
      expires_at: expiresAt,
      synced_to_ai_service: true,
      synced_to_ai_at: new Date(),
    });

    await this.outboxService.createEvent('ai_quota_queue', 'SUBSCRIPTION_UPDATED', {
      event: 'SUBSCRIPTION_UPDATED',
      user_id: userId,
      plan_slug: plan.slug,
      is_premium: plan.is_premium,
      ai_quotas: quotaSnapshot,
      timestamp: new Date().toISOString(),
    });

    return { subscription, plan };
  }

  async getUserSubscription(userId: string) {
    const sub = await this.subscriptionModel.findOne({ user_id: userId }).populate('plan_id').exec();
    if (!sub) return { status: 'FREE', plan_slug: 'free', is_premium: false };
    return sub;
  }

  async cancelUserSubscription(userId: string, dto: CancelSubscriptionDto) {
    const { reason } = dto;
    const sub = await this.subscriptionModel.findOne({ user_id: userId, status: 'ACTIVE' });
    if (!sub) throw new NotFoundException('Không tìm thấy gói đăng ký đang hoạt động');

    sub.status = 'CANCELLED';
    sub.cancelled_at = new Date();
    sub.auto_renew = false;
    await sub.save();

    await this.subscriptionHistoryModel.create({
      user_id: userId,
      subscription_id: sub._id,
      action_type: 'CANCEL',
      reason: reason ? reason : 'User requested cancellation',
    });

    return sub;
  }

  async getSubscriptionHistory(userId: string) {
    return this.subscriptionHistoryModel.find({ user_id: userId }).sort({ created_at: -1 }).exec();
  }

  // =========================================================================
  // 6. USER NOTES (CROSS-SERVICE NOTES)
  // =========================================================================

  async createUserNote(userId: string, dto: CreateUserNoteDto) {
    const { title, content, target_type, target_id, is_pinned } = dto;
    return this.noteModel.create({
      user_id: userId,
      title,
      content,
      target_type,
      target_id,
      is_pinned: is_pinned,
    });
  }

  async getUserNotes(userId: string, targetType?: string, targetId?: string) {
    const filter: Record<string, unknown> = { user_id: userId, status: { $ne: 'DELETED' } };
    if (targetType) filter.target_type = targetType;
    if (targetId) filter.target_id = targetId;
    return this.noteModel.find(filter).sort({ is_pinned: -1, created_at: -1 }).exec();
  }

  @ValidateObjectId()
  async updateUserNote(userId: string, noteId: string, dto: UpdateUserNoteDto) {
    const { title, content, is_pinned, status } = dto;
    const note = await this.noteModel.findOneAndUpdate(
      { _id: noteId, user_id: userId },
      {
        $set: {
          title,
          content,
          is_pinned,
          status,
        },
      },
      { new: true },
    );
    if (!note) throw new NotFoundException('Không tìm thấy ghi chú');
    return note;
  }

  @ValidateObjectId()
  async deleteUserNote(userId: string, noteId: string) {
    const note = await this.noteModel.findOneAndUpdate(
      { _id: noteId, user_id: userId },
      { $set: { status: 'DELETED' } },
      { new: true },
    );
    if (!note) throw new NotFoundException('Không tìm thấy ghi chú');
    return { success: true, message: 'Đã xóa ghi chú thành công' };
  }

  // =========================================================================
  // 7. BEHAVIOR TRACKING (ANALYTICS & TELEMETRY)
  // =========================================================================

  async trackBehavior(userId: string, dto: TrackBehaviorDto, ip?: string, userAgent?: string) {
    const { event_type, event_data, session_duration_seconds, platform, device_type } = dto;
    return this.behaviorModel.create({
      user_id: userId,
      event_type,
      event_data: event_data,
      session_duration_seconds: session_duration_seconds,
      platform: platform ? platform : 'WEB',
      device_type,
      ip_address: ip,
      user_agent: userAgent,
    });
  }

  // =========================================================================
  // 8. ADMIN MANAGEMENT & SYSTEM ANALYTICS (UC-A41, UC-A56, UC-A57)
  // =========================================================================

  async updateUserAccountStatus(userId: string, status: string, reason?: string) {
    const profile = await this.userProfileModel.findOneAndUpdate(
      { user_id: userId },
      { $set: { status } },
      { new: true },
    );
    if (!profile) throw new NotFoundException('Không tìm thấy tài khoản người dùng');

    const reasonText = reason ? reason : 'Không có';
    this.logger.log(`🛡️ Admin đã cập nhật trạng thái tài khoản User [${userId}] -> ${status} (Lý do: ${reasonText})`);
    return {
      message: `Cập nhật trạng thái tài khoản thành ${status} thành công`,
      user_id: userId,
      status: profile.status,
      reason,
    };
  }

  async getAdminSystemAnalytics() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [
      totalUsers,
      totalVipUsers,
      activeTodayBehaviors,
      gamificationStats,
      totalSubscriptions,
    ] = await Promise.all([
      this.userProfileModel.countDocuments(),
      this.userProfileModel.countDocuments({ is_premium: true }),
      this.behaviorModel.distinct('user_id', { created_at: { $gte: today } }),
      this.userGamificationModel.aggregate([
        {
          $group: {
            _id: null,
            total_xp: { $sum: '$total_xp' },
            avg_streak: { $avg: '$current_streak' },
            max_streak: { $max: '$longest_streak' },
          },
        },
      ]),
      this.subscriptionModel.countDocuments({ status: 'ACTIVE' }),
    ]);

    const gamification = gamificationStats[0] ? gamificationStats[0] : { total_xp: 0, avg_streak: 0, max_streak: 0 };

    return {
      overview: {
        total_users: totalUsers,
        total_vip_users: totalVipUsers,
        active_users_today: activeTodayBehaviors.length,
        active_subscriptions: totalSubscriptions,
        total_system_xp: gamification.total_xp,
        avg_user_streak: Math.round(gamification.avg_streak !== undefined ? gamification.avg_streak : 0),
        max_user_streak: gamification.max_streak,
      },
      timestamp: new Date(),
    };
  }

  async getAllUsers(query: {
    page?: number;
    limit?: number;
    search?: string;
    role?: string;
    status?: string;
    plan?: string;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  }) {
    const page = query.page && Number(query.page) > 0 ? Number(query.page) : 1;
    const limit = query.limit && Number(query.limit) > 0 ? Math.min(100, Number(query.limit)) : 20;
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = {};

    if (query.search && query.search.trim()) {
      const searchRegex = new RegExp(query.search.trim(), 'i');
      filter.$or = [
        { full_name: searchRegex },
        { email: searchRegex },
        { user_id: searchRegex },
      ];
    }

    if (query.role && query.role !== 'ALL') {
      filter.role = query.role.toUpperCase();
    }

    if (query.status && query.status !== 'ALL') {
      filter.status = query.status.toUpperCase();
    }

    if (query.plan && query.plan !== 'ALL') {
      if (query.plan.toLowerCase() === 'vip' || query.plan.toLowerCase() === 'premium') {
        filter.is_premium = true;
      } else if (query.plan.toLowerCase() === 'free') {
        filter.is_premium = false;
      } else {
        filter.current_plan_slug = query.plan.toLowerCase();
      }
    }

    const sortField = query.sortBy ? query.sortBy : 'created_at';
    const sortDirection = query.sortOrder === 'asc' ? 1 : -1;
    const sort: Record<string, 1 | -1> = { [sortField]: sortDirection };

    const [total, profiles] = await Promise.all([
      this.userProfileModel.countDocuments(filter),
      this.userProfileModel.find(filter).sort(sort).skip(skip).limit(limit).exec(),
    ]);

    const userIds = profiles.map((p) => p.user_id);
    const gamifications = await this.userGamificationModel.find({ user_id: { $in: userIds } }).exec();
    const gamificationMap = new Map(gamifications.map((g) => [g.user_id, g]));

    const items = profiles.map((p) => {
      const g = gamificationMap.get(p.user_id);
      return {
        ...p.toObject(),
        total_xp: g?.total_xp !== undefined ? g.total_xp : 0,
        current_streak: g?.current_streak !== undefined ? g.current_streak : 0,
        level: g?.level !== undefined ? g.level : 1,
        gems: g?.gems !== undefined ? g.gems : 0,
        league: g?.league ? g.league : 'BRONZE',
      };
    });

    return {
      items,
      pagination: {
        total,
        page,
        limit,
        totalPages: total > 0 ? Math.ceil(total / limit) : 1,
      },
    };
  }
}

