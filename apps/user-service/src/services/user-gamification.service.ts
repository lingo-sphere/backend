// Service xử lý thông tin tài khoản, thống kê học tập, thành tích và gamification của học viên.
import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ValidateObjectId } from '@libs/common/src';
import { UserGamification, UserGamificationModel } from '@apps/user-service/src/schemas/user-gamification.schema';
import { UserXpLog, UserXpLogModel, XpSourceType } from '@apps/user-service/src/schemas/user-xp-log.schema';
import { UserDailyActivity, UserDailyActivityModel } from '@apps/user-service/src/schemas/user-daily-activity.schema';
import { UserDailyGoal, UserDailyGoalModel } from '@apps/user-service/src/schemas/user-daily-goal.schema';
import { UserProfile, UserProfileDocument, UserProfileModel } from '@apps/user-service/src/schemas/user-profile.schema';
import { SetDailyGoalDto } from '@apps/user-service/src/dto/user-daily-goal.dto';

@Injectable()
export class UserGamificationService {
  private readonly logger = new Logger(UserGamificationService.name);

  constructor(
    @InjectModel(UserGamification.name) private readonly userGamificationModel: UserGamificationModel,
    @InjectModel(UserXpLog.name) private readonly xpLogModel: UserXpLogModel,
    @InjectModel(UserDailyActivity.name) private readonly dailyActivityModel: UserDailyActivityModel,
    @InjectModel(UserDailyGoal.name) private readonly dailyGoalModel: UserDailyGoalModel,
    @InjectModel(UserProfile.name) private readonly userProfileModel: UserProfileModel,
  ) {}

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

  /**
   * Lấy chuỗi ngày theo múi giờ Việt Nam (UTC+7) để tính streak/daily activity chính xác theo ngày địa phương.
   */
  private getVietnamDateString(offsetDays: number = 0): string {
    const vnOffsetMs = 7 * 60 * 60 * 1000;
    const targetMs = Date.now() + vnOffsetMs + offsetDays * 24 * 60 * 60 * 1000;
    return new Date(targetMs).toISOString().split('T')[0];
  }

  async updateStreak(userId: string): Promise<{
    gamification: any;
    streakUpdated: boolean;
    current_streak: number;
    longest_streak: number;
    is_new_record: boolean;
  }> {
    const today = this.getVietnamDateString(0);
    const gamification = await this.getGamification(userId);

    if (gamification.last_streak_date === today) {
      return {
        gamification,
        streakUpdated: false,
        current_streak: gamification.current_streak,
        longest_streak: gamification.longest_streak,
        is_new_record: false,
      };
    }

    const yesterday = this.getVietnamDateString(-1);
    let isNewRecord = false;

    if (gamification.last_streak_date === yesterday) {
      gamification.current_streak += 1;
      if (gamification.current_streak > gamification.longest_streak) {
        gamification.longest_streak = gamification.current_streak;
        isNewRecord = true;
      }
    } else if (!gamification.last_streak_date) {
      gamification.current_streak = 1;
      gamification.longest_streak = 1;
      isNewRecord = true;
    } else {
      if (gamification.streak_freezes_left > 0) {
        gamification.streak_freezes_left -= 1;
        gamification.current_streak += 1;
        this.logger.log(`🛡️ User ${userId} đã kích hoạt Streak Freeze để cứu chuỗi Streak!`);
        if (gamification.current_streak > gamification.longest_streak) {
          gamification.longest_streak = gamification.current_streak;
          isNewRecord = true;
        }
      } else {
        gamification.current_streak = 1;
      }
    }

    gamification.last_streak_date = today;
    if (gamification.current_streak > gamification.longest_streak) {
      gamification.longest_streak = gamification.current_streak;
      isNewRecord = true;
    }
    await gamification.save();

    try {
      await this.userProfileModel.updateOne(
        { user_id: userId },
        { $set: { streak_count: gamification.current_streak } }
      );
    } catch (profErr) {
      this.logger.warn(`Không thể đồng bộ streak_count sang user_profiles: ${profErr}`);
    }

    return {
      gamification,
      streakUpdated: true,
      current_streak: gamification.current_streak,
      longest_streak: gamification.longest_streak,
      is_new_record: isNewRecord,
    };
  }

  async useStreakFreeze(userId: string) {
    const gamification = await this.getGamification(userId);
    gamification.streak_freezes_left += 1;
    await gamification.save();
    return gamification;
  }

  async getLeaderboard(
    period: 'all' | 'weekly' | 'monthly' | 'streak' | 'study_time' = 'weekly',
    limit: number = 20,
  ) {
    const safeLimit = Math.max(1, Math.min(limit || 20, 100));
    if (period === 'study_time') {
      return this.getMonthlyStudyTimeLeaderboard(safeLimit);
    }

    const sortQuery: Record<string, 1 | -1> =
      period === 'streak'
        ? { current_streak: -1, longest_streak: -1, total_xp: -1 }
        : period === 'all'
          ? { total_xp: -1 }
          : period === 'monthly'
            ? { monthly_xp: -1 }
            : { weekly_xp: -1 };

    const xpField: 'total_xp' | 'monthly_xp' | 'weekly_xp' =
      period === 'all' || period === 'streak'
        ? 'total_xp'
        : period === 'monthly'
          ? 'monthly_xp'
          : 'weekly_xp';

    const topGamers = await this.userGamificationModel
      .find()
      .sort(sortQuery)
      .limit(safeLimit * 3)
      .exec();

    const userIds = topGamers.map((g) => g.user_id).filter(Boolean);
    const profiles: UserProfileDocument[] = await this.userProfileModel
      .find({ user_id: { $in: userIds } })
      .select('user_id full_name avatar_url streak_count')
      .exec();

    const profileMap = new Map<string, UserProfileDocument>(
      profiles.map((p) => [String(p.user_id), p]),
    );
    const result = [];

    for (const g of topGamers) {
      const profile = profileMap.get(String(g.user_id));
      if (!profile) continue;
      const effectiveStreak = Math.max(g.current_streak ?? 0, profile.streak_count ?? 0);
      result.push({
        rank: result.length + 1,
        user_id: g.user_id,
        full_name: profile.full_name,
        avatar_url: profile.avatar_url ?? null,
        xp: g[xpField] !== undefined ? g[xpField] : 0,
        level: g.level,
        current_streak: effectiveStreak,
        longest_streak: Math.max(g.longest_streak ?? 0, effectiveStreak),
        streak_days: effectiveStreak,
        league: g.league,
      });
      if (result.length >= safeLimit) break;
    }

    return result;
  }

  private async getMonthlyStudyTimeLeaderboard(safeLimit: number) {
    const todayVn = this.getVietnamDateString(0);
    const [yearStr, monthStr] = todayVn.split('-');
    const year = Number(yearStr);
    const month = Number(monthStr);
    const monthKey = `${yearStr}-${monthStr}`;
    const monthStart = `${monthKey}-01`;
    const nextYear = month === 12 ? year + 1 : year;
    const nextMonthStr = String(month === 12 ? 1 : month + 1).padStart(2, '0');
    const nextMonthStart = `${nextYear}-${nextMonthStr}-01`;

    const aggregated = await this.dailyActivityModel
      .aggregate<{ _id: string; study_minutes: number }>([
        {
          $match: {
            isDeleted: { $ne: true },
            activity_date: { $gte: monthStart, $lt: nextMonthStart },
            minutes_spent: { $gt: 0 },
          },
        },
        {
          $group: {
            _id: '$user_id',
            study_minutes: { $sum: '$minutes_spent' },
          },
        },
        { $sort: { study_minutes: -1, _id: 1 } },
        { $limit: safeLimit * 3 },
      ])
      .exec();

    const userIds = aggregated.map((row) => String(row._id)).filter(Boolean);
    if (!userIds.length) return [];

    const [profiles, gamifications] = await Promise.all([
      this.userProfileModel
        .find({ user_id: { $in: userIds } })
        .select('user_id full_name avatar_url streak_count')
        .exec(),
      this.userGamificationModel
        .find({ user_id: { $in: userIds } })
        .select('user_id current_streak longest_streak level league')
        .exec(),
    ]);

    const profileMap = new Map<string, UserProfileDocument>(
      profiles.map((p) => [String(p.user_id), p]),
    );
    const gamificationMap = new Map<string, UserGamification>(
      gamifications.map((g) => [String(g.user_id), g]),
    );

    const result = [];
    for (const row of aggregated) {
      const userId = String(row._id);
      const profile = profileMap.get(userId);
      if (!profile) continue;
      const g = gamificationMap.get(userId);
      const effectiveStreak = Math.max(g?.current_streak ?? 0, profile.streak_count ?? 0);
      result.push({
        rank: result.length + 1,
        user_id: userId,
        full_name: profile.full_name,
        avatar_url: profile.avatar_url ?? null,
        study_minutes: Math.max(0, Math.round(row.study_minutes || 0)),
        month_key: monthKey,
        xp: 0,
        level: g?.level ?? 1,
        current_streak: effectiveStreak,
        longest_streak: Math.max(g?.longest_streak ?? 0, effectiveStreak),
        streak_days: effectiveStreak,
        league: g?.league ?? 'BRONZE',
      });
      if (result.length >= safeLimit) break;
    }

    return result;
  }

  @ValidateObjectId()
  async getXpLogs(userId: string, limit: number = 30) {
    return this.xpLogModel.find({ user_id: userId }).sort({ created_at: -1 }).limit(limit).exec();
  }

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
    const today = this.getVietnamDateString(0);

    const updated = await this.dailyActivityModel.findOneAndUpdate(
      { user_id: userId, activity_date: today },
      {
        $inc: {
          xp_gained: data.xpEarned || 0,
          minutes_spent: data.minutesSpent || 0,
          practice_questions_count: data.practicesCompleted || 0,
          lessons_completed_count: data.lessonsCompleted || 0,
          exams_completed_count: data.examsCompleted || 0,
          vocabulary_reviewed_count: data.vocabReviewed || 0,
        },
        $set: { streak_updated: true },
      },
      { upsert: true, new: true },
    );

    await this.updateDailyGoalProgress(userId, today, data);

    return updated;
  }

  @ValidateObjectId()
  async getDailyActivities(userId: string, days: number = 30) {
    const safeDays = Math.max(1, Math.floor(Number(days) || 30));
    const startDateVn = this.getVietnamDateString(-(safeDays - 1));
    return this.dailyActivityModel
      .find({
        user_id: userId,
        isDeleted: { $ne: true },
        activity_date: { $gte: startDateVn },
      })
      .sort({ activity_date: -1 })
      .limit(safeDays)
      .exec();
  }

  async setDailyGoal(userId: string, dto: SetDailyGoalDto) {
    const { date, goal_type, target_value } = dto;
    const targetDate = date ? date : this.getVietnamDateString(0);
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
    const targetDate = date ? date : this.getVietnamDateString(0);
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
      if (goal.goal_type === 'XP' && data.xpEarned) increment = data.xpEarned;
      else if (goal.goal_type === 'TIME' && data.minutesSpent) increment = data.minutesSpent;
      else if (goal.goal_type === 'PRACTICE' && data.practicesCompleted) increment = data.practicesCompleted;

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

  async resetUserGamification(userId: string) {
    if (!userId) {
      return { success: false, message: 'Thiếu userId' };
    }
    await Promise.all([
      this.userGamificationModel.findOneAndUpdate(
        { user_id: userId },
        {
          $set: {
            total_xp: 0,
            weekly_xp: 0,
            monthly_xp: 0,
            level: 1,
            current_streak: 0,
            longest_streak: 0,
            streak_freezes_left: 2,
            league: 'BRONZE',
            unlocked_badges: [],
          },
        },
        { upsert: true },
      ).exec(),
      this.xpLogModel.deleteMany({ user_id: userId }).exec(),
      this.dailyActivityModel.deleteMany({ user_id: userId }).exec(),
      this.dailyGoalModel.deleteMany({ user_id: userId }).exec(),
    ]);
    return { success: true };
  }
}
