import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MediaServiceController } from '@apps/media-service/src/media-service.controller';
import { MediaServiceService } from '@apps/media-service/src/media-service.service';
import { configOptions } from '@libs/config/configuration';
import { MEDIA_SERVICE_CONFIG } from '@libs/config/ports.config';

import { DiscoveryClientService } from '@libs/config/src';

@Module({
    imports: [
        ConfigModule.forRoot({
            ...configOptions,
            load: [MEDIA_SERVICE_CONFIG],
        }),
    ],
    controllers: [MediaServiceController],
    providers: [
        MediaServiceService,
        ConfigService,
        {
            provide: DiscoveryClientService,
            useFactory: (configService: ConfigService) => new DiscoveryClientService(configService, 'media'),
            inject: [ConfigService],
        },
    ],
})
export class MediaServiceModule { }
