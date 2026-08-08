import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { NotificationServiceController } from '@apps/notification-service/src/notification-service.controller';
import { NotificationServiceService } from '@apps/notification-service/src/notification-service.service';
import { configOptions } from '@libs/config/configuration';
import { NOTIFICATION_SERVICE_CONFIG } from '@libs/config/ports.config';

@Module({
    imports: [
        ConfigModule.forRoot({
            ...configOptions,
            load: [NOTIFICATION_SERVICE_CONFIG],
        }),
    ],
    controllers: [NotificationServiceController],
    providers: [NotificationServiceService, ConfigService],
})
export class NotificationServiceModule { }
