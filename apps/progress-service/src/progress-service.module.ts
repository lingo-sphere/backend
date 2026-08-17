import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { ProgressServiceController } from '@apps/progress-service/src/progress-service.controller';
import { ProgressServiceService } from '@apps/progress-service/src/progress-service.service';
import { configOptions } from '@libs/config/configuration';
import { PROGRESS_SERVICE_CONFIG } from '@libs/config/ports.config';
import { DiscoveryClientService } from '@libs/config/src';

import { UserCourseProgress, UserCourseProgressSchema } from '@apps/progress-service/src/schemas/user-course-progress.schema';
import { UserLessonRecord, UserLessonRecordSchema } from '@apps/progress-service/src/schemas/user-lesson-record.schema';
import { UserXpLog, UserXpLogSchema } from '@apps/progress-service/src/schemas/user-xp-log.schema';

@Module({
  imports: [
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
      { name: UserLessonRecord.name, schema: UserLessonRecordSchema },
      { name: UserXpLog.name, schema: UserXpLogSchema },
    ]),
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
