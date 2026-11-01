// Module cấu hình các thành phần controllers, providers và schemas cho exam-service.

import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { ExamServiceController } from '@apps/exam-service/src/exam-service.controller';
import { ExamServiceService } from '@apps/exam-service/src/exam-service.service';
import { ExamService } from '@apps/exam-service/src/services/exam.service';
import { ExamContentService } from '@apps/exam-service/src/services/exam-content.service';
import { ExamAttemptService } from '@apps/exam-service/src/services/exam-attempt.service';
import { ExamProfileService } from '@apps/exam-service/src/services/exam-profile.service';
import { ExamAnalyticsService } from '@apps/exam-service/src/services/exam-analytics.service';
import { ExamAutoSubmitCron } from '@apps/exam-service/src/services/exam-auto-submit.cron';
import { ToeicAiImporterService } from '@apps/exam-service/src/services/toeic-ai-importer.service';
import { configOptions } from '@libs/config/configuration';
import { EXAM_SERVICE_CONFIG } from '@libs/config/ports.config';
import { DiscoveryClientService } from '@libs/config/src';
import { InternalSecretGuard, OutboxModule, RabbitMQModule, RedisModule, BetterStackModule } from '@libs/common/src';

import { ToeicExam, ToeicExamSchema } from '@apps/exam-service/src/schemas/toeic-exam.schema';
import { ToeicPart, ToeicPartSchema } from '@apps/exam-service/src/schemas/toeic-part.schema';
import { ToeicPassage, ToeicPassageSchema } from '@apps/exam-service/src/schemas/toeic-passage.schema';
import { ToeicQuestion, ToeicQuestionSchema } from '@apps/exam-service/src/schemas/toeic-question.schema';
import { ToeicExamQuestion, ToeicExamQuestionSchema } from '@apps/exam-service/src/schemas/toeic-exam-question.schema';
import { ExamAttempt, ExamAttemptSchema } from '@apps/exam-service/src/schemas/exam-attempt.schema';
import { ExamAnswer, ExamAnswerSchema } from '@apps/exam-service/src/schemas/exam-answer.schema';
import { ToeicPartAnalysis, ToeicPartAnalysisSchema } from '@apps/exam-service/src/schemas/toeic-part-analysis.schema';
import { ToeicAnswerAnalysis, ToeicAnswerAnalysisSchema } from '@apps/exam-service/src/schemas/toeic-answer-analysis.schema';
import {
  ToeicLearningProfile,
  ToeicLearningProfileSchema,
  ToeicProfilePart,
  ToeicProfilePartSchema,
  ToeicProfileSkill,
  ToeicProfileSkillSchema,
} from '@apps/exam-service/src/schemas/toeic-learning-profile.schema';
import { ToeicRecommendation, ToeicRecommendationSchema } from '@apps/exam-service/src/schemas/toeic-recommendation.schema';
import {
  ToeicImportBatch,
  ToeicImportBatchSchema,
  ToeicImportQuestion,
  ToeicImportQuestionSchema,
} from '@apps/exam-service/src/schemas/toeic-import-batch.schema';
import {
  ToeicAdminAuditLog,
  ToeicAdminAuditLogSchema,
  ToeicExamVersion,
  ToeicExamVersionSchema,
  ToeicQuestionVersion,
  ToeicQuestionVersionSchema,
} from '@apps/exam-service/src/schemas/toeic-audit-log.schema';
import {
  ToeicSpeakingAnswer,
  ToeicSpeakingAnswerSchema,
  ToeicSpeakingQuestion,
  ToeicSpeakingQuestionSchema,
} from '@apps/exam-service/src/schemas/toeic-speaking.schema';
import {
  ToeicWritingAnswer,
  ToeicWritingAnswerSchema,
  ToeicWritingQuestion,
  ToeicWritingQuestionSchema,
} from '@apps/exam-service/src/schemas/toeic-writing.schema';
import {
  ToeicSkillsAttempt,
  ToeicSkillsAttemptSchema,
  ToeicSkillsExam,
  ToeicSkillsExamQuestion,
  ToeicSkillsExamQuestionSchema,
  ToeicSkillsExamSchema,
} from '@apps/exam-service/src/schemas/toeic-skills-exam.schema';

@Module({
  imports: [
    BetterStackModule,
    ConfigModule.forRoot({
      ...configOptions,
      load: [EXAM_SERVICE_CONFIG],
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
      { name: ToeicExam.name, schema: ToeicExamSchema },
      { name: ToeicPart.name, schema: ToeicPartSchema },
      { name: ToeicPassage.name, schema: ToeicPassageSchema },
      { name: ToeicQuestion.name, schema: ToeicQuestionSchema },
      { name: ToeicExamQuestion.name, schema: ToeicExamQuestionSchema },
      { name: ExamAttempt.name, schema: ExamAttemptSchema },
      { name: ExamAnswer.name, schema: ExamAnswerSchema },
      { name: ToeicPartAnalysis.name, schema: ToeicPartAnalysisSchema },
      { name: ToeicAnswerAnalysis.name, schema: ToeicAnswerAnalysisSchema },
      { name: ToeicLearningProfile.name, schema: ToeicLearningProfileSchema },
      { name: ToeicProfilePart.name, schema: ToeicProfilePartSchema },
      { name: ToeicProfileSkill.name, schema: ToeicProfileSkillSchema },
      { name: ToeicRecommendation.name, schema: ToeicRecommendationSchema },
      { name: ToeicImportBatch.name, schema: ToeicImportBatchSchema },
      { name: ToeicImportQuestion.name, schema: ToeicImportQuestionSchema },
      { name: ToeicQuestionVersion.name, schema: ToeicQuestionVersionSchema },
      { name: ToeicExamVersion.name, schema: ToeicExamVersionSchema },
      { name: ToeicAdminAuditLog.name, schema: ToeicAdminAuditLogSchema },
      { name: ToeicSpeakingQuestion.name, schema: ToeicSpeakingQuestionSchema },
      { name: ToeicSpeakingAnswer.name, schema: ToeicSpeakingAnswerSchema },
      { name: ToeicWritingQuestion.name, schema: ToeicWritingQuestionSchema },
      { name: ToeicWritingAnswer.name, schema: ToeicWritingAnswerSchema },
      { name: ToeicSkillsExam.name, schema: ToeicSkillsExamSchema },
      { name: ToeicSkillsExamQuestion.name, schema: ToeicSkillsExamQuestionSchema },
      { name: ToeicSkillsAttempt.name, schema: ToeicSkillsAttemptSchema },
    ]),
    RedisModule,
    RabbitMQModule,
    OutboxModule,
    ScheduleModule.forRoot(),
  ],
  controllers: [ExamServiceController],
  providers: [
    ExamService,
    ExamContentService,
    ExamAttemptService,
    ExamProfileService,
    ExamAnalyticsService,
    ExamServiceService,
    ToeicAiImporterService,
    ExamAutoSubmitCron,
    {
      provide: APP_GUARD,
      useClass: InternalSecretGuard,
    },
    {
      provide: DiscoveryClientService,
      useFactory: (configService: ConfigService) => new DiscoveryClientService(configService, 'exam'),
      inject: [ConfigService],
    },
  ],
  exports: [
    ExamService,
    ExamContentService,
    ExamAttemptService,
    ExamProfileService,
    ExamAnalyticsService,
    ExamServiceService,
    ToeicAiImporterService,
  ],
})
export class ExamServiceModule {}
