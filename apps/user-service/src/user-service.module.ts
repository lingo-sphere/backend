import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { UserServiceController } from '@apps/user-service/src/user-service.controller';
import { UserServiceService } from '@apps/user-service/src/user-service.service';
import { configOptions } from '@libs/config/configuration';
import { USER_SERVICE_CONFIG } from '@libs/config/ports.config';
import { DiscoveryClientService } from '@libs/config/src';
import { RabbitMQModule, RedisModule } from '@libs/common/src';

// Schemas
import { UserProfile, UserProfileSchema } from '@apps/user-service/src/schemas/user-profile.schema';
import { UserGamification, UserGamificationSchema } from '@apps/user-service/src/schemas/user-gamification.schema';
import { UserSetting, UserSettingSchema } from '@apps/user-service/src/schemas/user-setting.schema';
import { UserBehaviorTracking, UserBehaviorTrackingSchema } from '@apps/user-service/src/schemas/user-behavior-tracking.schema';
import { UserXpLog, UserXpLogSchema } from '@apps/user-service/src/schemas/user-xp-log.schema';
import { UserDailyActivity, UserDailyActivitySchema } from '@apps/user-service/src/schemas/user-daily-activity.schema';
import { Achievement, AchievementSchema } from '@apps/user-service/src/schemas/achievement.schema';
import { UserAchievement, UserAchievementSchema } from '@apps/user-service/src/schemas/user-achievement.schema';

@Module({
  imports: [
    ConfigModule.forRoot({
      ...configOptions,
      load: [USER_SERVICE_CONFIG],
    }),
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        uri: configService.getOrThrow<string>('mongo.uri'),
      }),
      inject: [ConfigService],
    }),
    MongooseModule.forFeature([
      { name: UserProfile.name, schema: UserProfileSchema },
      { name: UserGamification.name, schema: UserGamificationSchema },
      { name: UserSetting.name, schema: UserSettingSchema },
      { name: UserBehaviorTracking.name, schema: UserBehaviorTrackingSchema },
      { name: UserXpLog.name, schema: UserXpLogSchema },
      { name: UserDailyActivity.name, schema: UserDailyActivitySchema },
      { name: Achievement.name, schema: AchievementSchema },
      { name: UserAchievement.name, schema: UserAchievementSchema },
    ]),
    RedisModule,
    RabbitMQModule,
  ],
  controllers: [UserServiceController],
  providers: [
    UserServiceService,
    ConfigService,
    {
      provide: DiscoveryClientService,
      useFactory: (configService: ConfigService) => new DiscoveryClientService(configService, 'user'),
      inject: [ConfigService],
    },
  ],
  exports: [UserServiceService],
})
export class UserServiceModule {}
