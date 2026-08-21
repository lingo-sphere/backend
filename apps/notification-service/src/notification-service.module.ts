import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { NotificationServiceController } from '@apps/notification-service/src/notification-service.controller';
import { NotificationServiceService } from '@apps/notification-service/src/notification-service.service';
import { configOptions } from '@libs/config/configuration';
import { NOTIFICATION_SERVICE_CONFIG } from '@libs/config/ports.config';
import { DiscoveryClientService } from '@libs/config/src';
import { RabbitMQModule } from '@libs/common/src';
import { EmailService } from './email/email.service';

import { Notification, NotificationSchema } from '@apps/notification-service/src/schemas/notification.schema';
import { NotificationTemplate, NotificationTemplateSchema } from '@apps/notification-service/src/schemas/notification-template.schema';

@Module({
  imports: [
    ConfigModule.forRoot({
      ...configOptions,
      load: [NOTIFICATION_SERVICE_CONFIG],
    }),
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        uri: configService.getOrThrow<string>('mongo.uri'),
      }),
      inject: [ConfigService],
    }),
    MongooseModule.forFeature([
      { name: Notification.name, schema: NotificationSchema },
      { name: NotificationTemplate.name, schema: NotificationTemplateSchema },
    ]),
    RabbitMQModule,
  ],
  controllers: [NotificationServiceController],
  providers: [
    NotificationServiceService,
    EmailService,
    ConfigService,
    {
      provide: DiscoveryClientService,
      useFactory: (configService: ConfigService) => new DiscoveryClientService(configService, 'notification'),
      inject: [ConfigService],
    },
  ],
  exports: [NotificationServiceService, EmailService],
})
export class NotificationServiceModule {}
