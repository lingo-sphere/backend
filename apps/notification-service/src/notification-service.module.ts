import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { NotificationServiceController } from '@apps/notification-service/src/notification-service.controller';
import { NotificationServiceService } from '@apps/notification-service/src/notification-service.service';
import { configOptions } from '@libs/config/configuration';
import { NOTIFICATION_SERVICE_CONFIG } from '@libs/config/ports.config';

import { MongooseModule } from '@nestjs/mongoose';
import { DiscoveryClientService } from '@libs/config/src';

@Module({
    imports: [
        ConfigModule.forRoot({
            ...configOptions,
            load: [NOTIFICATION_SERVICE_CONFIG],
        }),
        MongooseModule.forRootAsync({
            imports: [ConfigModule],
            useFactory: (configService: ConfigService) => ({
                uri: configService.get<string>('notification.mongo.uri'),
            }),
            inject: [ConfigService],
        }),
    ],
    controllers: [NotificationServiceController],
    providers: [
        NotificationServiceService,
        ConfigService,
        {
            provide: DiscoveryClientService,
            useFactory: (configService: ConfigService) => new DiscoveryClientService(configService, 'notification'),
            inject: [ConfigService],
        },
    ],
})
export class NotificationServiceModule { }
