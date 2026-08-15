import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { CommunityServiceController } from '@apps/community-service/src/community-service.controller';
import { CommunityServiceService } from '@apps/community-service/src/community-service.service';
import { configOptions } from '@libs/config/configuration';
import { COMMUNITY_SERVICE_CONFIG } from '@libs/config/ports.config';

import { DiscoveryClientService } from '@libs/config/src';

@Module({
    imports: [
        ConfigModule.forRoot({
            ...configOptions,
            load: [COMMUNITY_SERVICE_CONFIG],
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
