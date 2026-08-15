import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AiServiceController } from '@apps/ai-service/src/ai-service.controller';
import { AiServiceService } from '@apps/ai-service/src/ai-service.service';
import { configOptions } from '@libs/config/configuration';
import { AI_SERVICE_CONFIG } from '@libs/config/ports.config';

import { MongooseModule } from '@nestjs/mongoose';
import { DiscoveryClientService } from '@libs/config/src';

@Module({
    imports: [
        ConfigModule.forRoot({
            ...configOptions,
            load: [AI_SERVICE_CONFIG],
        }),
        MongooseModule.forRootAsync({
            imports: [ConfigModule],
            useFactory: (configService: ConfigService) => ({
                uri: configService.get<string>('ai.mongo.uri'),
            }),
            inject: [ConfigService],
        }),
    ],
    controllers: [AiServiceController],
    providers: [
        AiServiceService,
        ConfigService,
        {
            provide: DiscoveryClientService,
            useFactory: (configService: ConfigService) => new DiscoveryClientService(configService, 'ai'),
            inject: [ConfigService],
        },
    ],
})
export class AiServiceModule { }
