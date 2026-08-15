import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ExamServiceController } from '@apps/exam-service/src/exam-service.controller';
import { ExamServiceService } from '@apps/exam-service/src/exam-service.service';
import { configOptions } from '@libs/config/configuration';
import { EXAM_SERVICE_CONFIG } from '@libs/config/ports.config';

import { MongooseModule } from '@nestjs/mongoose';
import { DiscoveryClientService } from '@libs/config/src';

@Module({
    imports: [
        ConfigModule.forRoot({
            ...configOptions,
            load: [EXAM_SERVICE_CONFIG],
        }),
        MongooseModule.forRootAsync({
            imports: [ConfigModule],
            useFactory: (configService: ConfigService) => ({
                uri: configService.get<string>('exam.mongo.uri'),
            }),
            inject: [ConfigService],
        }),
    ],
    controllers: [ExamServiceController],
    providers: [
        ExamServiceService,
        ConfigService,
        {
            provide: DiscoveryClientService,
            useFactory: (configService: ConfigService) => new DiscoveryClientService(configService, 'exam'),
            inject: [ConfigService],
        },
    ],
})
export class ExamServiceModule { }
