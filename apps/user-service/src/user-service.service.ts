import { BadRequestException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { UserProfile, UserProfileModel } from '@apps/user-service/src/schemas/user-profile.schema';
import { UserGamification, UserGamificationModel } from '@apps/user-service/src/schemas/user-gamification.schema';
import { UserSetting, UserSettingModel } from '@apps/user-service/src/schemas/user-setting.schema';
import { UserBehaviorTracking, UserBehaviorTrackingModel } from '@apps/user-service/src/schemas/user-behavior-tracking.schema';
import { UserXpLog, UserXpLogModel, XpSourceType } from '@apps/user-service/src/schemas/user-xp-log.schema';
import { UserDailyActivity, UserDailyActivityModel } from '@apps/user-service/src/schemas/user-daily-activity.schema';
import { Achievement, AchievementModel } from '@apps/user-service/src/schemas/achievement.schema';
import { UserAchievement, UserAchievementModel } from '@apps/user-service/src/schemas/user-achievement.schema';

// DTOs
import { CreateUserProfileDto } from '@apps/user-service/src/dto/create-user-profile.dto';
import { UpdateUserProfileDto } from '@apps/user-service/src/dto/update-user-profile.dto';
import { UpdateUserSettingsDto } from '@apps/user-service/src/dto/update-user-settings.dto';
import { TrackBehaviorDto } from '@apps/user-service/src/dto/track-behavior.dto';
import { CreateAchievementDto } from '@apps/user-service/src/dto/create-achievement.dto';
import { RabbitMQService, ValidateObjectId } from '@libs/common/src';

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
    @InjectModel(Achievement.name) private readonly achievementModel: AchievementModel,
    @InjectModel(UserAchievement.name) private readonly userAchievementModel: UserAchievementModel,
    private readonly rabbitMQService: RabbitMQService,
  ) {}

  onModuleInit() {
    this.listenToUserQueues();
  }

  private async listenToUserQueues() {
    // 1. Profile Creation Sync from Auth Service
    await this.rabbitMQService.consume('user_profile_queue', async (data) => {
      if (data && data.user_id && data.email && data.full_name) {
        try {
          await this.createProfile({
            user_id: data.user_id,
            email: data.email,
            full_name: data.full_name,
          });
        } catch (err: any) {
          this.logger.error(`Error processing user_profile_queue: ${err.message}`);
        }
      }
    });

    // 2. Global Event Listener for Learning Activities (Practice, Course, Exam)
    await this.rabbitMQService.consume('user_queue', async (data) => {
      if (!data || !data.user_id) return;
      try {
        const userId = data.user_id;
        const xp = data.xp_earned || 0;
        const event = data.event || 'PRACTICE_COMPLETED';

        this.logger.log(`📥 Nhận sự kiện [${event}] cho User: ${userId}, XP: +${xp}`);

        if (xp > 0) {
          let sourceType = XpSourceType.PRACTICE;
          if (event === 'LESSON_COMPLETED') sourceType = XpSourceType.LESSON;
          else if (event === 'TOEIC_ATTEMPT_SUBMITTED') sourceType = XpSourceType.EXAM;
          else if (event === 'LISTENING_COMPLETED') sourceType = XpSourceType.LISTENING;
          else if (event === 'SPEAKING_COMPLETED') sourceType = XpSourceType.SPEAKING;
          else if (event === 'WRITING_COMPLETED') sourceType = XpSourceType.WRITING;

          await this.addXp(userId, xp, sourceType, data.session_id || data.exercise_id || data.lesson_id, `Hoàn thành ${event}`);
        }

        // Cập nhật Streak và hoạt động trong ngày
        await this.updateStreak(userId);
        await this.recordDailyActivity(userId, {
          xpEarned: xp,
          minutesStudied: data.duration_seconds ? Math.round(data.duration_seconds / 60) : 5,
          practicesCompleted: event.includes('PRACTICE') || event.includes('LISTENING') || event.includes('SPEAKING') || event.includes('WRITING') ? 1 : 0,
          lessonsCompleted: event === 'LESSON_COMPLETED' ? 1 : 0,
          examsCompleted: event === 'TOEIC_ATTEMPT_SUBMITTED' ? 1 : 0,
        });

        // Kiểm tra mở khóa thành tựu
        await this.checkAndUnlockAchievements(userId);
      } catch (err: any) {
        this.logger.error(`Error processing user_queue: ${err.message}`);
      }
    });

    // 3. Fallback XP queue
    await this.rabbitMQService.consume('user_xp_queue', async (data) => {
      if (data && data.user_id && data.xp_gained) {
        try {
          await this.addXp(data.user_id, data.xp_gained, XpSourceType.PRACTICE, data.source_id, data.description);
        } catch {}
      }
    });
  }

  getHello(): string {
    return 'User Service Running with Gamification & Behavioral Analytics!';
  }

  // =========================================================================
  // 1. USER PROFILE & SETTINGS
  // =========================================================================

  async createProfile(dto: CreateUserProfileDto) {
    const existing = await this.userProfileModel.findOne({ user_id: dto.user_id });

    if (existing) {
      let isChanged = false;
      if (dto.email && existing.email !== dto.email) {
        existing.email = dto.email;
        isChanged = true;
      }
      if (dto.full_name && existing.full_name !== dto.full_name) {
        existing.full_name = dto.full_name;
        isChanged = true;
      }
      if (isChanged) {
        await existing.save();
        this.logger.log(`🔄 Đã đồng bộ thông tin chính xác từ Auth sang User Profile: [${dto.user_id}] - [${dto.full_name}]`);
      }
      return existing;
    }

    const profile = await this.userProfileModel.create({
      user_id: dto.user_id,
      email: dto.email,
      full_name: dto.full_name,
    });

    await this.userGamificationModel.findOneAndUpdate(
      { user_id: dto.user_id },
      {
        $setOnInsert: {
          user_id: dto.user_id,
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
    );

    await this.userSettingModel.findOneAndUpdate(
      { user_id: dto.user_id },
      { $setOnInsert: { user_id: dto.user_id } },
      { upsert: true, new: true },
    );

    this.logger.log(`👤 Đã tạo hồ sơ cho user: [${dto.user_id}] - [${dto.email}]`);
    return profile;
  }

  @ValidateObjectId()
  async getProfile(userId: string, userEmail?: string) {
    let profile = await this.userProfileModel.findOne({ user_id: userId });

    if (!profile) {
      this.logger.warn(`[Self-Healing] 🛡️ Phát hiện thiếu Profile cho [${userId}] -> Đang tự động tạo bù ngay lập tức!`);
      profile = await this.createProfile({
        user_id: userId,
        email: userEmail || `${userId}@lingosphere.local`,
        full_name: userEmail ? userEmail.split('@')[0] : 'Học Viên Mới',
      });
    }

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

    let settings = await this.userSettingModel.findOne({ user_id: userId });
    if (!settings) {
      settings = await this.userSettingModel.create({ user_id: userId });
    }

    return {
      profile,
      gamification,
      settings,
    };
  }

  @ValidateObjectId()
  async updateProfile(userId: string, dto: UpdateUserProfileDto) {
    return this.userProfileModel.findOneAndUpdate(
      { user_id: userId },
      { $set: dto },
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
    return this.userSettingModel.findOneAndUpdate(
      { user_id: userId },
      { $set: dto },
      { new: true, upsert: true },
    );
  }

  // =========================================================================
  // 2. GAMIFICATION (XP, LEVEL, STREAKS, LEADERBOARD)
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
    sourceType: XpSourceType = XpSourceType.PRACTICE,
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
    const newWeeklyXp = (gamification.weekly_xp || 0) + amount;
    const newMonthlyXp = (gamification.monthly_xp || 0) + amount;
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
      xp_amount: amount,
      source_type: sourceType,
      source_id: sourceId,
      description: description || `Nhận ${amount} XP từ ${sourceType}`,
      balance_after: newTotalXp,
    });

    return gamification;
  }

  async updateStreak(userId: string) {
    const today = new Date().toISOString().split('T')[0];
    const gamification = await this.getGamification(userId);

    if (gamification.last_streak_date === today) {
      // Đã học hôm nay rồi, không cần tính lại Streak
      return gamification;
    }

    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    if (gamification.last_streak_date === yesterday) {
      // Học liên tục ngày hôm qua -> Tăng streak
      gamification.current_streak += 1;
      if (gamification.current_streak > gamification.longest_streak) {
        gamification.longest_streak = gamification.current_streak;
      }
    } else if (!gamification.last_streak_date) {
      // Ngày đầu tiên bắt đầu chuỗi streak
      gamification.current_streak = 1;
      gamification.longest_streak = 1;
    } else {
      // Bị đứt chuỗi -> Kiểm tra có Streak Freeze không
      if (gamification.streak_freezes_left > 0) {
        gamification.streak_freezes_left -= 1;
        gamification.current_streak += 1; // Giữ chuỗi nhờ bảo vệ
        this.logger.log(`🛡️ User ${userId} đã kích hoạt Streak Freeze để cứu chuỗi Streak!`);
      } else {
        gamification.current_streak = 1; // Bắt đầu lại từ 1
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
        full_name: profile?.full_name || 'Học viên ẩn danh',
        avatar_url: profile?.avatar_url,
        xp: g[sortField] || 0,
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
  // 3. DAILY ACTIVITIES & HABIT TRACKING
  // =========================================================================

  async recordDailyActivity(
    userId: string,
    data: {
      xpEarned?: number;
      minutesStudied?: number;
      practicesCompleted?: number;
      lessonsCompleted?: number;
      examsCompleted?: number;
      vocabWordsLearned?: number;
    },
  ) {
    const today = new Date().toISOString().split('T')[0];

    const updated = await this.dailyActivityModel.findOneAndUpdate(
      { user_id: userId, date: today },
      {
        $inc: {
          xp_earned: data.xpEarned || 0,
          minutes_studied: data.minutesStudied || 0,
          practices_completed: data.practicesCompleted || 0,
          lessons_completed: data.lessonsCompleted || 0,
          exams_completed: data.examsCompleted || 0,
          vocab_words_learned: data.vocabWordsLearned || 0,
        },
      },
      { upsert: true, new: true },
    );

    const profile = await this.userProfileModel.findOne({ user_id: userId });
    const targetMinutes = profile?.learning_goal_minutes_per_day || 15;
    if (updated.minutes_studied >= targetMinutes && !updated.daily_goal_met) {
      updated.daily_goal_met = true;
      await updated.save();
    }

    return updated;
  }

  @ValidateObjectId()
  async getDailyActivities(userId: string, days: number = 30) {
    return this.dailyActivityModel.find({ user_id: userId }).sort({ date: -1 }).limit(days).exec();
  }

  // =========================================================================
  // 4. BEHAVIOR TRACKING (ANALYTICS & TELEMETRY)
  // =========================================================================

  async trackBehavior(userId: string, dto: TrackBehaviorDto, ip?: string, userAgent?: string) {
    return this.behaviorModel.create({
      user_id: userId,
      event_type: dto.event_type,
      event_data: dto.event_data || {},
      session_duration_seconds: dto.session_duration_seconds || 0,
      platform: dto.platform || 'WEB',
      device_type: dto.device_type,
      ip_address: ip,
      user_agent: userAgent,
    });
  }

  // =========================================================================
  // 5. ACHIEVEMENTS & BADGES
  // =========================================================================

  async createAchievement(dto: CreateAchievementDto) {
    return this.achievementModel.create(dto);
  }

  async getAllAchievements(userId?: string) {
    const all = await this.achievementModel.find({ is_active: true }).exec();
    if (!userId) return all;

    const userAchievements = await this.userAchievementModel.find({ user_id: userId }).exec();
    const userMap = new Map(userAchievements.map((ua) => [ua.achievement_id.toString(), ua]));

    return all.map((ach) => {
      const userAch = userMap.get(ach._id.toString());
      return {
        ...ach.toObject(),
        progress: userAch?.current_progress || 0,
        is_unlocked: userAch?.is_unlocked || false,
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
      if (ach.category === 'STREAK') progress = gamification.current_streak;
      else if (ach.category === 'XP') progress = gamification.total_xp;

      let userAch = await this.userAchievementModel.findOne({ user_id: userId, achievement_id: ach._id });
      if (!userAch) {
        userAch = await this.userAchievementModel.create({
          user_id: userId,
          achievement_id: ach._id,
          current_progress: progress,
          is_unlocked: progress >= ach.required_value,
          unlocked_at: progress >= ach.required_value ? new Date() : undefined,
        });
      } else if (!userAch.is_unlocked && progress >= ach.required_value) {
        userAch.current_progress = progress;
        userAch.is_unlocked = true;
        userAch.unlocked_at = new Date();
        await userAch.save();
        this.logger.log(`🏆 Chúc mừng User ${userId} đã mở khóa danh hiệu: [${ach.name}]!`);
      }
    }
  }

  @ValidateObjectId()
  async claimAchievementReward(userId: string, achievementId: string) {
    const userAch = await this.userAchievementModel.findOne({ user_id: userId, achievement_id: achievementId });
    if (!userAch || !userAch.is_unlocked) {
      throw new BadRequestException('Bạn chưa mở khóa danh hiệu này');
    }
    if (userAch.is_claimed) {
      throw new BadRequestException('Bạn đã nhận phần thưởng của danh hiệu này rồi');
    }

    const ach = await this.achievementModel.findById(achievementId);
    if (!ach) throw new NotFoundException('Không tìm thấy danh hiệu');

    userAch.is_claimed = true;
    userAch.claimed_at = new Date();
    await userAch.save();

    // Thưởng XP và Gems
    if (ach.reward_xp > 0) {
      await this.addXp(userId, ach.reward_xp, XpSourceType.ACHIEVEMENT, achievementId, `Thưởng danh hiệu: ${ach.name}`);
    }
    if (ach.reward_gems > 0) {
      await this.userGamificationModel.findOneAndUpdate(
        { user_id: userId },
        { $inc: { gems: ach.reward_gems } },
      );
    }

    return {
      message: `Đã nhận thành công +${ach.reward_xp} XP và +${ach.reward_gems} Gems!`,
      reward_xp: ach.reward_xp,
      reward_gems: ach.reward_gems,
    };
  }
}
