import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { PracticeServiceController } from '@apps/practice-service/src/practice-service.controller';
import { PracticeServiceService } from '@apps/practice-service/src/practice-service.service';
import { configOptions } from '@libs/config/configuration';
import { PRACTICE_SERVICE_CONFIG } from '@libs/config/ports.config';

import { MongooseModule } from '@nestjs/mongoose';
import { DiscoveryClientService } from '@libs/config/src';

@Module({
    imports: [
        ConfigModule.forRoot({
            ...configOptions,
            load: [PRACTICE_SERVICE_CONFIG],
        }),
        MongooseModule.forRootAsync({
            imports: [ConfigModule],
            useFactory: (configService: ConfigService) => ({
                uri: configService.get<string>('practice.mongo.uri'),
            }),
            inject: [ConfigService],
        }),
    ],
    controllers: [PracticeServiceController],
    providers: [
        PracticeServiceService,
        ConfigService,
        {
            provide: DiscoveryClientService,
            useFactory: (configService: ConfigService) => new DiscoveryClientService(configService, 'practice'),
            inject: [ConfigService],
        },
    ],
})
export class PracticeServiceModule { }
