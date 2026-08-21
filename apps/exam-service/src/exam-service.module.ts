import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { ExamServiceController } from '@apps/exam-service/src/exam-service.controller';
import { ExamServiceService } from '@apps/exam-service/src/exam-service.service';
import { configOptions } from '@libs/config/configuration';
import { EXAM_SERVICE_CONFIG } from '@libs/config/ports.config';
import { DiscoveryClientService } from '@libs/config/src';
import { RabbitMQModule, OutboxModule } from '@libs/common/src';

import { ToeicExam, ToeicExamSchema } from '@apps/exam-service/src/schemas/toeic-exam.schema';
import { ExamQuestion, ExamQuestionSchema } from '@apps/exam-service/src/schemas/exam-question.schema';
import { ExamAttempt, ExamAttemptSchema } from '@apps/exam-service/src/schemas/exam-attempt.schema';
import { ExamAnswer, ExamAnswerSchema } from '@apps/exam-service/src/schemas/exam-answer.schema';

@Module({
  imports: [
    ConfigModule.forRoot({
      ...configOptions,
      load: [EXAM_SERVICE_CONFIG],
    }),
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        uri: configService.getOrThrow<string>('mongo.uri'),
      }),
      inject: [ConfigService],
    }),
    MongooseModule.forFeature([
      { name: ToeicExam.name, schema: ToeicExamSchema },
      { name: ExamQuestion.name, schema: ExamQuestionSchema },
      { name: ExamAttempt.name, schema: ExamAttemptSchema },
      { name: ExamAnswer.name, schema: ExamAnswerSchema },
    ]),
    RabbitMQModule,
    OutboxModule,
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
  exports: [ExamServiceService],
})
export class ExamServiceModule {}
