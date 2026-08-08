import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ProgressServiceController } from '@apps/progress-service/src/progress-service.controller';
import { ProgressServiceService } from '@apps/progress-service/src/progress-service.service';
import { configOptions } from '@libs/config/configuration';
import { PROGRESS_SERVICE_CONFIG } from '@libs/config/ports.config';

@Module({
    imports: [
        ConfigModule.forRoot({
            ...configOptions,
            load: [PROGRESS_SERVICE_CONFIG],
        }),
    ],
    controllers: [ProgressServiceController],
    providers: [ProgressServiceService, ConfigService],
})
export class ProgressServiceModule { }
