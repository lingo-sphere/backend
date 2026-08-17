import { Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { UserProfile, UserProfileModel } from '@apps/user-service/src/schemas/user-profile.schema';
import { UserGamification, UserGamificationModel } from '@apps/user-service/src/schemas/user-gamification.schema';
import { UserSetting, UserSettingModel } from '@apps/user-service/src/schemas/user-setting.schema';
import { CreateUserProfileDto } from '@apps/user-service/src/dto/create-user-profile.dto';
import { UpdateUserProfileDto } from '@apps/user-service/src/dto/update-user-profile.dto';
import { UpdateUserSettingsDto } from '@apps/user-service/src/dto/update-user-settings.dto';
import { RabbitMQService } from '@libs/common/src';

@Injectable()
export class UserServiceService implements OnModuleInit {
  constructor(
    @InjectModel(UserProfile.name) private readonly userProfileModel: UserProfileModel,
    @InjectModel(UserGamification.name) private readonly userGamificationModel: UserGamificationModel,
    @InjectModel(UserSetting.name) private readonly userSettingModel: UserSettingModel,
    private readonly rabbitMQService: RabbitMQService,
  ) {}

  onModuleInit() {
    this.listenToUserQueues();
  }

  private async listenToUserQueues() {
    await this.rabbitMQService.consume('user_profile_queue', async (data) => {
      if (data && data.user_id && data.email && data.full_name) {
        console.log(`👤 [USER SERVICE] Auto-creating profile for User [${data.user_id}] via RabbitMQ Event`);
        try {
          await this.createProfile({
            user_id: data.user_id,
            email: data.email,
            full_name: data.full_name,
          });
        } catch (err) {
          console.warn(`Could not create profile for user [${data.user_id}]: ${err.message}`);
        }
      }
    });

    await this.rabbitMQService.consume('user_xp_queue', async (data) => {
      if (data && data.user_id && data.xp_gained) {
        console.log(`🎮 [USER SERVICE] Auto-awarding +${data.xp_gained} XP to User [${data.user_id}] via RabbitMQ Event`);
        try {
          await this.addXp(data.user_id, data.xp_gained);
        } catch (err) {
          console.warn(`Could not award XP to user [${data.user_id}]: ${err.message}`);
        }
      }
    });
  }

  getHello(): string {
    return 'Hello World from User Service!';
  }

  async createProfile(dto: CreateUserProfileDto) {
    const existing = await this.userProfileModel.findOne({ user_id: dto.user_id });
    if (existing) {
      return existing;
    }

    const profile = await this.userProfileModel.create({
      user_id: dto.user_id,
      email: dto.email,
      full_name: dto.full_name,
    });

    await this.userGamificationModel.create({
      user_id: dto.user_id,
      total_xp: 0,
      level: 1,
      current_streak: 0,
      longest_streak: 0,
      gems: 0,
    });

    await this.userSettingModel.create({
      user_id: dto.user_id,
    });

    return profile;
  }

  async getProfile(userId: string) {
    const profile = await this.userProfileModel.findOne({ user_id: userId });
    if (!profile) {
      throw new NotFoundException(`User profile not found for ID: ${userId}`);
    }
    const gamification = await this.userGamificationModel.findOne({ user_id: userId });
    const settings = await this.userSettingModel.findOne({ user_id: userId });

    return {
      profile,
      gamification,
      settings,
    };
  }

  async updateProfile(userId: string, dto: UpdateUserProfileDto) {
    const updated = await this.userProfileModel.findOneAndUpdate(
      { user_id: userId },
      { $set: dto },
      { new: true },
    );
    if (!updated) {
      throw new NotFoundException(`User profile not found for ID: ${userId}`);
    }
    return updated;
  }

  async getSettings(userId: string) {
    const settings = await this.userSettingModel.findOne({ user_id: userId });
    if (!settings) {
      throw new NotFoundException(`Settings not found for user ID: ${userId}`);
    }
    return settings;
  }

  async updateSettings(userId: string, dto: UpdateUserSettingsDto) {
    const updated = await this.userSettingModel.findOneAndUpdate(
      { user_id: userId },
      { $set: dto },
      { new: true, upsert: true },
    );
    return updated;
  }

  async getGamification(userId: string) {
    const gamification = await this.userGamificationModel.findOne({ user_id: userId });
    if (!gamification) {
      throw new NotFoundException(`Gamification data not found for user ID: ${userId}`);
    }
    return gamification;
  }

  async addXp(userId: string, amount: number) {
    const gamification = await this.userGamificationModel.findOne({ user_id: userId });
    if (!gamification) {
      throw new NotFoundException(`Gamification data not found for user ID: ${userId}`);
    }

    const newXp = gamification.total_xp + amount;
    const newLevel = Math.floor(newXp / 100) + 1;

    gamification.total_xp = newXp;
    gamification.level = newLevel;
    await gamification.save();

    return gamification;
  }
}
