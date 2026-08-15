import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { NotificationServiceController } from '@apps/notification-service/src/notification-service.controller';
import { NotificationServiceService } from '@apps/notification-service/src/notification-service.service';
import { configOptions } from '@libs/config/configuration';
import { NOTIFICATION_SERVICE_CONFIG } from '@libs/config/ports.config';

import { DiscoveryClientService } from '@libs/config/src';

@Module({
    imports: [
        ConfigModule.forRoot({
            ...configOptions,
            load: [NOTIFICATION_SERVICE_CONFIG],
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
