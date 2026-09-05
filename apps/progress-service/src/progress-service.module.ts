/**
 * @file progress-service.module.ts
 * @description Module cấu hình các thành phần (controllers, providers) cho progress-service
 */

import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { HttpModule } from '@nestjs/axios';
import { ProgressServiceController } from '@apps/progress-service/src/progress-service.controller';
import { ProgressServiceService } from '@apps/progress-service/src/progress-service.service';
import { configOptions } from '@libs/config/configuration';
import { PROGRESS_SERVICE_CONFIG } from '@libs/config/ports.config';
import { DiscoveryClientService } from '@libs/config/src';
import { OutboxModule, RabbitMQModule, RedisModule } from '@libs/common/src';

import { UserCourseProgress, UserCourseProgressSchema } from '@apps/progress-service/src/schemas/user-course-progress.schema';
import { UserModuleProgress, UserModuleProgressSchema } from '@apps/progress-service/src/schemas/user-module-progress.schema';
import { UserLessonRecord, UserLessonRecordSchema } from '@apps/progress-service/src/schemas/user-lesson-record.schema';
import { UserSkillSubmission, UserSkillSubmissionSchema } from '@apps/progress-service/src/schemas/user-skill-submission.schema';
import { UserRoadmapProgress, UserRoadmapProgressSchema } from '@apps/progress-service/src/schemas/user-roadmap-progress.schema';

@Module({
  imports: [
    HttpModule,
    ConfigModule.forRoot({
      ...configOptions,
      load: [PROGRESS_SERVICE_CONFIG],
    }),
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        uri: configService.getOrThrow<string>('mongo.uri'),
      }),
      inject: [ConfigService],
    }),
    MongooseModule.forFeature([
      { name: UserCourseProgress.name, schema: UserCourseProgressSchema },
      { name: UserModuleProgress.name, schema: UserModuleProgressSchema },
      { name: UserLessonRecord.name, schema: UserLessonRecordSchema },
      { name: UserSkillSubmission.name, schema: UserSkillSubmissionSchema },
      { name: UserRoadmapProgress.name, schema: UserRoadmapProgressSchema },
    ]),
    RedisModule,
    RabbitMQModule,
    OutboxModule,
  ],
  controllers: [ProgressServiceController],
  providers: [
    ProgressServiceService,
    ConfigService,
    {
      provide: DiscoveryClientService,
      useFactory: (configService: ConfigService) => new DiscoveryClientService(configService, 'progress'),
      inject: [ConfigService],
    },
  ],
  exports: [ProgressServiceService],
})
export class ProgressServiceModule {}
