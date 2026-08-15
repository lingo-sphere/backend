import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ProgressServiceController } from '@apps/progress-service/src/progress-service.controller';
import { ProgressServiceService } from '@apps/progress-service/src/progress-service.service';
import { configOptions } from '@libs/config/configuration';
import { PROGRESS_SERVICE_CONFIG } from '@libs/config/ports.config';

import { MongooseModule } from '@nestjs/mongoose';
import { DiscoveryClientService } from '@libs/config/src';

@Module({
    imports: [
        ConfigModule.forRoot({
            ...configOptions,
            load: [PROGRESS_SERVICE_CONFIG],
        }),
        MongooseModule.forRootAsync({
            imports: [ConfigModule],
            useFactory: (configService: ConfigService) => ({
                uri: configService.get<string>('progress.mongo.uri'),
            }),
            inject: [ConfigService],
        }),
    ],
    controllers: [ProgressServiceController],
    providers: [
        ProgressServiceService,
        ConfigService,
        {
            provide: DiscoveryClientService,
            useFactory: (configService: ConfigService) => new DiscoveryClientService(configService, 'progress'),
            inject: [ConfigService],
        },
    ],
})
export class ProgressServiceModule { }
