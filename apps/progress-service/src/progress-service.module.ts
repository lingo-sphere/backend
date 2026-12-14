import { MediaReferenceModule } from '@libs/common/src/media-reference.module';
import { IndependentGradingModule } from '@libs/common/src/independent-grading/independent-grading.module';
import { CourseIndependentGradingController } from './independent-grading.controller';
import { CourseSubmittedRecordingsController } from './submitted-recordings.controller';
import { CourseMeasurementProfile, CourseMeasurementProfileSchema } from './schemas/course-measurement-profile.schema';
import { CourseMeasurementService } from './services/course-measurement.service';
import { CourseMeasurementController } from './course-measurement.controller';
import { JwtStrategy } from '@libs/common/src/strategies/jwt.strategy';
import { CourseAssessmentService } from './services/course-assessment.service';
// Module cấu hình các thành phần controllers, schemas và domain services cho progress-service.

import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { HttpModule } from '@nestjs/axios';
import { ScheduleModule } from '@nestjs/schedule';
import { ProgressServiceController } from '@apps/progress-service/src/progress-service.controller';
import { ProgressServiceService } from '@apps/progress-service/src/progress-service.service';
import { CourseProgressService } from '@apps/progress-service/src/services/course-progress.service';
import { CourseScheduleService } from '@apps/progress-service/src/services/course-schedule.service';
import { StudyReminderScheduler } from '@apps/progress-service/src/services/study-reminder.scheduler';
import { AssessmentProgressService } from '@apps/progress-service/src/services/assessment-progress.service';
import { SkillSubmissionService } from '@apps/progress-service/src/services/skill-submission.service';
import { ProgressAnalyticsService } from '@apps/progress-service/src/services/progress-analytics.service';
import { ProgressEventConsumer } from '@apps/progress-service/src/services/progress-event.consumer';
import { configOptions } from '@libs/config/configuration';
import { PROGRESS_SERVICE_CONFIG } from '@libs/config/ports.config';
import { DiscoveryClientService } from '@libs/config/src';
import { IdempotencyModule, InternalSecretGuard, OutboxModule, RabbitMQModule, RedisModule, BetterStackModule } from '@libs/common/src';

import { UserCourseProgress, UserCourseProgressSchema } from '@apps/progress-service/src/schemas/user-course-progress.schema';
import { UserModuleProgress, UserModuleProgressSchema } from '@apps/progress-service/src/schemas/user-module-progress.schema';
import { UserLessonRecord, UserLessonRecordSchema } from '@apps/progress-service/src/schemas/user-lesson-record.schema';
import { UserSkillSubmission, UserSkillSubmissionSchema } from '@apps/progress-service/src/schemas/user-skill-submission.schema';
import { CourseTestSession, CourseTestSessionSchema } from '@apps/progress-service/src/schemas/course-test-session.schema';
import { CourseMistakeExplanation, CourseMistakeExplanationSchema } from '@apps/progress-service/src/schemas/course-mistake-explanation.schema';
import { ProgressAutoSubmitCron } from '@apps/progress-service/src/services/progress-auto-submit.cron';

@Module({
  imports: [
    MediaReferenceModule.register('PROGRESS'),
    IndependentGradingModule,
    BetterStackModule,
    HttpModule,
    ScheduleModule.forRoot(),
    ConfigModule.forRoot({
      ...configOptions,
      load: [PROGRESS_SERVICE_CONFIG],
    }),
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        uri: configService.getOrThrow<string>('mongo.uri'),
        maxPoolSize: 10,
        minPoolSize: 1,
        maxIdleTimeMS: 30000,
        serverSelectionTimeoutMS: 5000,
      }),
      inject: [ConfigService],
    }),
    MongooseModule.forFeature([
      { name: CourseMeasurementProfile.name, schema: CourseMeasurementProfileSchema },
      { name: UserCourseProgress.name, schema: UserCourseProgressSchema },
      { name: UserModuleProgress.name, schema: UserModuleProgressSchema },
      { name: UserLessonRecord.name, schema: UserLessonRecordSchema },
      { name: UserSkillSubmission.name, schema: UserSkillSubmissionSchema },
      { name: CourseTestSession.name, schema: CourseTestSessionSchema },
      { name: CourseMistakeExplanation.name, schema: CourseMistakeExplanationSchema },
    ]),
    RedisModule,
    RabbitMQModule,
    OutboxModule,
    IdempotencyModule,
  ],
  controllers: [CourseIndependentGradingController, CourseSubmittedRecordingsController, ProgressServiceController, CourseMeasurementController],
  providers: [JwtStrategy, CourseMeasurementService,
    ProgressServiceService,
    CourseProgressService,
    CourseScheduleService,
    StudyReminderScheduler,
    AssessmentProgressService,
    CourseAssessmentService,
    SkillSubmissionService,
    ProgressAnalyticsService,
    ProgressEventConsumer,
    ProgressAutoSubmitCron,
    {
      provide: APP_GUARD,
      useClass: InternalSecretGuard,
    },
    {
      provide: DiscoveryClientService,
      useFactory: (configService: ConfigService) => new DiscoveryClientService(configService, 'progress'),
      inject: [ConfigService],
    },
  ],
  exports: [
    ProgressServiceService,
    CourseProgressService,
    CourseScheduleService,
    AssessmentProgressService,
    CourseAssessmentService,
    SkillSubmissionService,
    ProgressAnalyticsService,
  ],
})
export class ProgressServiceModule {}
