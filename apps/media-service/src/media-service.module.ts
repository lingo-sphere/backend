import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MediaServiceController } from '@apps/media-service/src/media-service.controller';
import { MediaServiceService } from '@apps/media-service/src/media-service.service';
import { configOptions } from '@libs/config/configuration';
import { MEDIA_SERVICE_CONFIG } from '@libs/config/ports.config';

import { MongooseModule } from '@nestjs/mongoose';
import { DiscoveryClientService } from '@libs/config/src';

@Module({
    imports: [
        ConfigModule.forRoot({
            ...configOptions,
            load: [MEDIA_SERVICE_CONFIG],
        }),
        MongooseModule.forRootAsync({
            imports: [ConfigModule],
            useFactory: (configService: ConfigService) => ({
                uri: configService.get<string>('media.mongo.uri'),
            }),
            inject: [ConfigService],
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
