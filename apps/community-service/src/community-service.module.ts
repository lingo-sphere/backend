/**
 * @file community-service.module.ts
 * @description Module cấu hình các thành phần (controllers, providers) cho community-service
 */

import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { CommunityServiceController } from '@apps/community-service/src/community-service.controller';
import { CommunityServiceService } from '@apps/community-service/src/community-service.service';
import { configOptions } from '@libs/config/configuration';
import { COMMUNITY_SERVICE_CONFIG } from '@libs/config/ports.config';

import { MongooseModule } from '@nestjs/mongoose';
import { DiscoveryClientService } from '@libs/config/src';

@Module({
    imports: [
        ConfigModule.forRoot({
            ...configOptions,
            load: [COMMUNITY_SERVICE_CONFIG],
        }),
        MongooseModule.forRootAsync({
            imports: [ConfigModule],
            useFactory: (configService: ConfigService) => ({
                uri: configService.get<string>('mongo.uri'),
            }),
            inject: [ConfigService],
        }),
    ],
    controllers: [CommunityServiceController],
    providers: [
        CommunityServiceService,
        ConfigService,
        {
            provide: DiscoveryClientService,
            useFactory: (configService: ConfigService) => new DiscoveryClientService(configService, 'community'),
            inject: [ConfigService],
        },
    ],
})
export class CommunityServiceModule { }
