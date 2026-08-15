import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { CommunityServiceController } from '@apps/community-service/src/community-service.controller';
import { CommunityServiceService } from '@apps/community-service/src/community-service.service';
import { configOptions } from '@libs/config/configuration';
import { COMMUNITY_SERVICE_CONFIG } from '@libs/config/ports.config';

@Module({
    imports: [
        ConfigModule.forRoot({
            ...configOptions,
            load: [COMMUNITY_SERVICE_CONFIG],
        }),
    ],
    controllers: [CommunityServiceController],
    providers: [CommunityServiceService, ConfigService],
})
export class CommunityServiceModule { }
