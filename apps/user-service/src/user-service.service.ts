import { Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { UserProfile, UserProfileModel } from '@apps/user-service/src/schemas/user-profile.schema';
import { UserGamification, UserGamificationModel } from '@apps/user-service/src/schemas/user-gamification.schema';
import { UserSetting, UserSettingModel } from '@apps/user-service/src/schemas/user-setting.schema';
import { CreateUserProfileDto } from '@apps/user-service/src/dto/create-user-profile.dto';
import { UpdateUserProfileDto } from '@apps/user-service/src/dto/update-user-profile.dto';
import { UpdateUserSettingsDto } from '@apps/user-service/src/dto/update-user-settings.dto';
import { RabbitMQService, ValidateObjectId } from '@libs/common/src';

@Injectable()
export class UserServiceService implements OnModuleInit {
  private readonly logger = new Logger(UserServiceService.name);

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
        try {
          await this.createProfile({
            user_id: data.user_id,
            email: data.email,
            full_name: data.full_name,
          });
        } catch {}
      }
    });

    await this.rabbitMQService.consume('user_xp_queue', async (data) => {
      if (data && data.user_id && data.xp_gained) {
        try {
          await this.addXp(data.user_id, data.xp_gained);
        } catch {}
      }
    });
  }

  getHello(): string {
    return 'Hello World from User Service!';
  }

  async createProfile(dto: CreateUserProfileDto) {
    const existing = await this.userProfileModel.findOne({ user_id: dto.user_id });

    // 🌟 ĐỒNG BỘ CHÍNH XÁC 100%: Nếu hồ sơ đã được tạo trước (do Lazy Self-Healing),
    // ta tự động cập nhật đúng Email và Tên thật từ Auth sang!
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
          level: 1,
          current_streak: 0,
          longest_streak: 0,
          gems: 0,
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

    // 🛡️ LỚP 1: TỰ ĐỘNG TẠO BÙ HỒ SƠ NẾU EVENT BỊ LỖI (LAZY SELF-HEALING)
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
        level: 1,
        current_streak: 0,
        longest_streak: 0,
        gems: 0,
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
    const updated = await this.userProfileModel.findOneAndUpdate(
      { user_id: userId },
      { $set: dto },
      { new: true, upsert: true },
    );
    return updated;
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
    const updated = await this.userSettingModel.findOneAndUpdate(
      { user_id: userId },
      { $set: dto },
      { new: true, upsert: true },
    );
    return updated;
  }

  @ValidateObjectId()
  async getGamification(userId: string) {
    let gamification = await this.userGamificationModel.findOne({ user_id: userId });
    if (!gamification) {
      gamification = await this.userGamificationModel.create({
        user_id: userId,
        total_xp: 0,
        level: 1,
        current_streak: 0,
        longest_streak: 0,
        gems: 0,
      });
    }
    return gamification;
  }

  @ValidateObjectId()
  async addXp(userId: string, amount: number) {
    let gamification = await this.userGamificationModel.findOne({ user_id: userId });
    if (!gamification) {
      gamification = await this.userGamificationModel.create({
        user_id: userId,
        total_xp: 0,
        level: 1,
        current_streak: 0,
        longest_streak: 0,
        gems: 0,
      });
    }

    const newXp = gamification.total_xp + amount;
    const newLevel = Math.floor(newXp / 100) + 1;

    gamification.total_xp = newXp;
    gamification.level = newLevel;
    await gamification.save();

    return gamification;
  }
}
