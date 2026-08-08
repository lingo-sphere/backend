import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { CourseServiceController } from '@apps/course-service/src/course-service.controller';
import { CourseServiceService } from '@apps/course-service/src/course-service.service';
import { configOptions } from '@libs/config/configuration';
import { COURSE_SERVICE_CONFIG } from '@libs/config/ports.config';

@Module({
    imports: [
        ConfigModule.forRoot({
            ...configOptions,
            load: [COURSE_SERVICE_CONFIG],
        }),
    ],
    controllers: [CourseServiceController],
    providers: [CourseServiceService, ConfigService],
})
export class CourseServiceModule { }
