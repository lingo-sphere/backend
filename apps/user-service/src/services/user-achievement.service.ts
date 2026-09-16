/**
 * @file user-achievement.service.ts
 * @description Service xử lý thông tin tài khoản, thống kê học tập, thành tích và gói cước
 */

import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ValidateObjectId } from '@libs/common/src';
import { Achievement, AchievementModel } from '@apps/user-service/src/schemas/achievement.schema';
import { UserAchievement, UserAchievementModel } from '@apps/user-service/src/schemas/user-achievement.schema';
import { UserGamification, UserGamificationModel } from '@apps/user-service/src/schemas/user-gamification.schema';
import { XpSourceType } from '@apps/user-service/src/schemas/user-xp-log.schema';
import { CreateAchievementDto } from '@apps/user-service/src/dto/create-achievement.dto';
import { UserGamificationService } from '@apps/user-service/src/services/user-gamification.service';

@Injectable()
export class UserAchievementService {
  private readonly logger = new Logger(UserAchievementService.name);

  constructor(
    @InjectModel(Achievement.name) private readonly achievementModel: AchievementModel,
    @InjectModel(UserAchievement.name) private readonly userAchievementModel: UserAchievementModel,
    @InjectModel(UserGamification.name) private readonly userGamificationModel: UserGamificationModel,
    private readonly gamificationService: UserGamificationService,
  ) {}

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
      rarity,
      xp_reward,
      gem_reward,
      display_order,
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
        progress_current: userAch?.progress_current,
        progress_target: ach.criteria?.value,
        progress_percent: userAch?.progress_percent,
        status: userAch?.status,
        is_claimed: userAch?.is_claimed,
        unlocked_at: userAch?.unlocked_at,
      };
    });
  }

  async checkAndUnlockAchievements(userId: string) {
    const gamification = await this.gamificationService.getGamification(userId);
    const achievements = await this.achievementModel.find({ is_active: true }).exec();

    for (const ach of achievements) {
      let progress = 0;
      const target = ach.criteria?.value;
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
      await this.gamificationService.addXp(userId, ach.xp_reward, XpSourceType.ACHIEVEMENT, achievementId, `Thưởng danh hiệu: ${ach.name_vi}`);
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

  async resetUserAchievements(userId: string) {
    if (!userId) {
      return { success: false, message: 'Thiếu userId' };
    }
    await this.userAchievementModel.deleteMany({ user_id: userId }).exec();
    return { success: true };
  }
}
