// Module cấu hình các thành phần controllers, providers và consumers cho user-service.

import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { UserServiceController } from '@apps/user-service/src/user-service.controller';
import { UserServiceService } from '@apps/user-service/src/user-service.service';
import { UserProfileService } from '@apps/user-service/src/services/user-profile.service';
import { UserGamificationService } from '@apps/user-service/src/services/user-gamification.service';
import { UserAchievementService } from '@apps/user-service/src/services/user-achievement.service';
import { UserSubscriptionService } from '@apps/user-service/src/services/user-subscription.service';
import { SubscriptionPlanService } from '@apps/user-service/src/services/subscription-plan.service';
import { PaymentOrderService } from '@apps/user-service/src/services/payment-order.service';
import { UserVoucherService } from '@apps/user-service/src/services/user-voucher.service';
import { UserNoteService } from '@apps/user-service/src/services/user-note.service';
import { SupportFaqVoteService } from '@apps/user-service/src/services/support-faq-vote.service';
import { configOptions } from '@libs/config/configuration';
import { USER_SERVICE_CONFIG } from '@libs/config/ports.config';
import { DiscoveryClientService } from '@libs/config/src';
import { IdempotencyModule, InternalSecretGuard, OutboxModule, RabbitMQModule, RedisModule, BetterStackModule } from '@libs/common/src';

import { UserProfile, UserProfileSchema } from '@apps/user-service/src/schemas/user-profile.schema';
import { UserGamification, UserGamificationSchema } from '@apps/user-service/src/schemas/user-gamification.schema';
import { UserSetting, UserSettingSchema } from '@apps/user-service/src/schemas/user-setting.schema';
import { UserBehaviorTracking, UserBehaviorTrackingSchema } from '@apps/user-service/src/schemas/user-behavior-tracking.schema';
import { UserXpLog, UserXpLogSchema } from '@apps/user-service/src/schemas/user-xp-log.schema';
import { UserDailyActivity, UserDailyActivitySchema } from '@apps/user-service/src/schemas/user-daily-activity.schema';
import { UserDailyGoal, UserDailyGoalSchema } from '@apps/user-service/src/schemas/user-daily-goal.schema';
import { Achievement, AchievementSchema } from '@apps/user-service/src/schemas/achievement.schema';
import { UserAchievement, UserAchievementSchema } from '@apps/user-service/src/schemas/user-achievement.schema';
import { SubscriptionPlan, SubscriptionPlanSchema } from '@apps/user-service/src/schemas/subscription-plan.schema';
import { UserSubscription, UserSubscriptionSchema } from '@apps/user-service/src/schemas/user-subscription.schema';
import { SubscriptionHistory, SubscriptionHistorySchema } from '@apps/user-service/src/schemas/subscription-history.schema';
import { SubscriptionEvent, SubscriptionEventSchema } from '@apps/user-service/src/schemas/subscription-event.schema';
import { UserNote, UserNoteSchema } from '@apps/user-service/src/schemas/user-note.schema';
import { ScheduleModule } from '@nestjs/schedule';
import { PaymentOrder, PaymentOrderSchema } from '@apps/user-service/src/schemas/payment-order.schema';
import { UserVoucher, UserVoucherSchema } from '@apps/user-service/src/schemas/user-voucher.schema';
import { SupportFaqVote, SupportFaqVoteSchema } from '@apps/user-service/src/schemas/support-faq-vote.schema';

@Module({
  imports: [
    BetterStackModule,
    ScheduleModule.forRoot(),
    ConfigModule.forRoot({
      ...configOptions,
      load: [USER_SERVICE_CONFIG],
    }),
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        uri: configService.getOrThrow<string>('mongo.uri'),
        maxPoolSize: 10,
        minPoolSize: 1,
        maxIdleTimeMS: 30000,
        serverSelectionTimeoutMS: 5000,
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
      { name: UserDailyGoal.name, schema: UserDailyGoalSchema },
      { name: Achievement.name, schema: AchievementSchema },
      { name: UserAchievement.name, schema: UserAchievementSchema },
      { name: SubscriptionPlan.name, schema: SubscriptionPlanSchema },
      { name: UserSubscription.name, schema: UserSubscriptionSchema },
      { name: SubscriptionHistory.name, schema: SubscriptionHistorySchema },
      { name: SubscriptionEvent.name, schema: SubscriptionEventSchema },
      { name: UserNote.name, schema: UserNoteSchema },
      { name: PaymentOrder.name, schema: PaymentOrderSchema },
      { name: UserVoucher.name, schema: UserVoucherSchema },
      { name: SupportFaqVote.name, schema: SupportFaqVoteSchema },
    ]),
    RedisModule,
    RabbitMQModule,
    OutboxModule,
    IdempotencyModule,
  ],
  controllers: [UserServiceController],
  providers: [
    UserProfileService,
    UserGamificationService,
    UserAchievementService,
    SubscriptionPlanService,
    PaymentOrderService,
    UserVoucherService,
    UserSubscriptionService,
    UserNoteService,
    SupportFaqVoteService,
    UserServiceService,
    {
      provide: APP_GUARD,
      useClass: InternalSecretGuard,
    },
    {
      provide: DiscoveryClientService,
      useFactory: (configService: ConfigService) => new DiscoveryClientService(configService, 'user'),
      inject: [ConfigService],
    },
  ],
  exports: [
    UserProfileService,
    UserGamificationService,
    UserAchievementService,
    SubscriptionPlanService,
    PaymentOrderService,
    UserVoucherService,
    UserSubscriptionService,
    UserNoteService,
    SupportFaqVoteService,
    UserServiceService,
  ],
})
export class UserServiceModule {}
