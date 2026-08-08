import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AiServiceController } from '@apps/ai-service/src/ai-service.controller';
import { AiServiceService } from '@apps/ai-service/src/ai-service.service';
import { configOptions } from '@libs/config/configuration';
import { AI_SERVICE_CONFIG } from '@libs/config/ports.config';

@Module({
    imports: [
        ConfigModule.forRoot({
            ...configOptions,
            load: [AI_SERVICE_CONFIG],
        }),
    ],
    controllers: [AiServiceController],
    providers: [AiServiceService, ConfigService],
})
export class AiServiceModule { }
