import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ExamServiceController } from '@apps/exam-service/src/exam-service.controller';
import { ExamServiceService } from '@apps/exam-service/src/exam-service.service';
import { configOptions } from '@libs/config/configuration';
import { EXAM_SERVICE_CONFIG } from '@libs/config/ports.config';

@Module({
    imports: [
        ConfigModule.forRoot({
            ...configOptions,
            load: [EXAM_SERVICE_CONFIG],
        }),
    ],
    controllers: [ExamServiceController],
    providers: [ExamServiceService, ConfigService],
})
export class ExamServiceModule { }
