// Module cấu hình các thành phần controllers, providers và consumer xử lý sự kiện cho notification-service.

import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { ScheduleModule } from '@nestjs/schedule';
import { NotificationServiceController } from '@apps/notification-service/src/notification-service.controller';
import { NotificationServiceService } from '@apps/notification-service/src/notification-service.service';
import { InAppNotificationService } from '@apps/notification-service/src/services/in-app-notification.service';
import { NotificationCampaignService } from '@apps/notification-service/src/services/notification-campaign.service';
import { NotificationEventConsumer } from '@apps/notification-service/src/services/notification-event.consumer';
import { ExpoPushService } from '@apps/notification-service/src/services/expo-push.service';
import { configOptions } from '@libs/config/configuration';
import { NOTIFICATION_SERVICE_CONFIG } from '@libs/config/ports.config';
import { DiscoveryClientService } from '@libs/config/src';
import { IdempotencyModule, InternalSecretGuard, RabbitMQModule, RedisModule, BetterStackModule } from '@libs/common/src';
import { EmailService } from '@apps/notification-service/src/email/email.service';

import { Notification, NotificationSchema } from '@apps/notification-service/src/schemas/notification.schema';
import { NotificationTemplate, NotificationTemplateSchema } from '@apps/notification-service/src/schemas/notification-template.schema';
import { UserNotificationPreference, UserNotificationPreferenceSchema } from '@apps/notification-service/src/schemas/user-notification-preference.schema';
import { DeviceRegistration, DeviceRegistrationSchema } from '@apps/notification-service/src/schemas/device-registration.schema';
import { NotificationSchedule, NotificationScheduleSchema } from '@apps/notification-service/src/schemas/notification-schedule.schema';
import { NotificationCampaign, NotificationCampaignSchema } from '@apps/notification-service/src/schemas/notification-campaign.schema';
import {
  ReminderInstance,
  ReminderInstanceSchema,
  ReminderRule,
  ReminderRuleSchema,
} from '@apps/notification-service/src/schemas/reminder-rule.schema';
import { AdminNotification, AdminNotificationSchema } from '@apps/notification-service/src/schemas/admin-notification.schema';
import { NotificationDeliveryLog, NotificationDeliveryLogSchema } from '@apps/notification-service/src/schemas/notification-delivery-log.schema';
import { NotificationAnalytics, NotificationAnalyticsSchema } from '@apps/notification-service/src/schemas/notification-analytics.schema';
import { EmailSubscription, EmailSubscriptionSchema } from '@apps/notification-service/src/schemas/email-subscription.schema';
import { InAppSetting, InAppSettingSchema } from '@apps/notification-service/src/schemas/in-app-setting.schema';
import { NotificationQueue, NotificationQueueSchema } from '@apps/notification-service/src/schemas/notification-queue.schema';

@Module({
  imports: [
    BetterStackModule,
    ScheduleModule.forRoot(),
    ConfigModule.forRoot({
      ...configOptions,
      load: [NOTIFICATION_SERVICE_CONFIG],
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
      { name: Notification.name, schema: NotificationSchema },
      { name: NotificationTemplate.name, schema: NotificationTemplateSchema },
      { name: UserNotificationPreference.name, schema: UserNotificationPreferenceSchema },
      { name: DeviceRegistration.name, schema: DeviceRegistrationSchema },
      { name: NotificationSchedule.name, schema: NotificationScheduleSchema },
      { name: NotificationCampaign.name, schema: NotificationCampaignSchema },
      { name: ReminderRule.name, schema: ReminderRuleSchema },
      { name: ReminderInstance.name, schema: ReminderInstanceSchema },
      { name: AdminNotification.name, schema: AdminNotificationSchema },
      { name: NotificationDeliveryLog.name, schema: NotificationDeliveryLogSchema },
      { name: NotificationAnalytics.name, schema: NotificationAnalyticsSchema },
      { name: EmailSubscription.name, schema: EmailSubscriptionSchema },
      { name: InAppSetting.name, schema: InAppSettingSchema },
      { name: NotificationQueue.name, schema: NotificationQueueSchema },
    ]),
    RedisModule,
    RabbitMQModule,
    IdempotencyModule,
  ],
  controllers: [NotificationServiceController],
  providers: [
    NotificationServiceService,
    InAppNotificationService,
    ExpoPushService,
    NotificationCampaignService,
    NotificationEventConsumer,
    EmailService,
    {
      provide: APP_GUARD,
      useClass: InternalSecretGuard,
    },
    {
      provide: DiscoveryClientService,
      useFactory: (configService: ConfigService) => new DiscoveryClientService(configService, 'notification'),
      inject: [ConfigService],
    },
  ],
  exports: [
    NotificationServiceService,
    InAppNotificationService,
    ExpoPushService,
    NotificationCampaignService,
    NotificationEventConsumer,
    EmailService,
  ],
})
export class NotificationServiceModule {}
