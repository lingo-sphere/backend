// Module cấu hình các thành phần controllers, schemas và domain services cho practice-service.

import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { PracticeServiceController } from '@apps/practice-service/src/practice-service.controller';
import { PracticeServiceService } from '@apps/practice-service/src/practice-service.service';
import { PracticeSetService } from '@apps/practice-service/src/services/practice-set.service';
import { SrsService } from '@apps/practice-service/src/services/srs.service';
import { ListeningPracticeService } from '@apps/practice-service/src/services/listening-practice.service';
import { SpeakingPracticeService } from '@apps/practice-service/src/services/speaking-practice.service';
import { WritingPracticeService } from '@apps/practice-service/src/services/writing-practice.service';
import { DailyJournalService } from '@apps/practice-service/src/services/daily-journal.service';
import { MistakeService } from '@apps/practice-service/src/services/mistake.service';
import { configOptions } from '@libs/config/configuration';
import { PRACTICE_SERVICE_CONFIG } from '@libs/config/ports.config';
import { DiscoveryClientService } from '@libs/config/src';
import { OutboxModule, RabbitMQModule, RedisModule } from '@libs/common/src';

import { PracticeSet, PracticeSetSchema } from '@apps/practice-service/src/schemas/practice-set.schema';
import { PracticeQuestion, PracticeQuestionSchema } from '@apps/practice-service/src/schemas/practice-question.schema';
import { PracticeSession, PracticeSessionSchema } from '@apps/practice-service/src/schemas/practice-session.schema';
import { PracticeAttempt, PracticeAttemptSchema } from '@apps/practice-service/src/schemas/practice-attempt.schema';
import { SpacedRepetitionSchedule, SpacedRepetitionScheduleSchema } from '@apps/practice-service/src/schemas/spaced-repetition-schedule.schema';
import { ListeningExercise, ListeningExerciseSchema } from '@apps/practice-service/src/schemas/listening-exercise.schema';
import { TranscriptSegment, TranscriptSegmentSchema } from '@apps/practice-service/src/schemas/transcript-segment.schema';
import { BlankConfiguration, BlankConfigurationSchema } from '@apps/practice-service/src/schemas/blank-configuration.schema';
import { BlankDefinition, BlankDefinitionSchema } from '@apps/practice-service/src/schemas/blank-definition.schema';
import { ListeningAttempt, ListeningAttemptSchema } from '@apps/practice-service/src/schemas/listening-attempt.schema';
import { ListeningBlankAttempt, ListeningBlankAttemptSchema } from '@apps/practice-service/src/schemas/listening-blank-attempt.schema';
import { SpeakingExercise, SpeakingExerciseSchema } from '@apps/practice-service/src/schemas/speaking-exercise.schema';
import { SpeakingAttempt, SpeakingAttemptSchema } from '@apps/practice-service/src/schemas/speaking-attempt.schema';
import { WritingExercise, WritingExerciseSchema } from '@apps/practice-service/src/schemas/writing-exercise.schema';
import { WritingSubmission, WritingSubmissionSchema } from '@apps/practice-service/src/schemas/writing-submission.schema';
import { WritingAiEvaluation, WritingAiEvaluationSchema } from '@apps/practice-service/src/schemas/writing-ai-evaluation.schema';
import { UserPracticeProfile, UserPracticeProfileSchema } from '@apps/practice-service/src/schemas/user-practice-profile.schema';
import { UserGeneratedContent, UserGeneratedContentSchema } from '@apps/practice-service/src/schemas/user-generated-content.schema';
import { PracticeContentStat, PracticeContentStatSchema } from '@apps/practice-service/src/schemas/practice-content-stat.schema';
import { UserDailyJournal, UserDailyJournalSchema } from '@apps/practice-service/src/schemas/user-daily-journal.schema';
import { UserMistake, UserMistakeSchema } from '@apps/practice-service/src/schemas/user-mistake.schema';

@Module({
  imports: [
    ConfigModule.forRoot({
      ...configOptions,
      load: [PRACTICE_SERVICE_CONFIG],
    }),
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        uri: configService.getOrThrow<string>('mongo.uri'),
      }),
      inject: [ConfigService],
    }),
    MongooseModule.forFeature([
      { name: PracticeSet.name, schema: PracticeSetSchema },
      { name: PracticeQuestion.name, schema: PracticeQuestionSchema },
      { name: PracticeSession.name, schema: PracticeSessionSchema },
      { name: PracticeAttempt.name, schema: PracticeAttemptSchema },
      { name: SpacedRepetitionSchedule.name, schema: SpacedRepetitionScheduleSchema },
      { name: ListeningExercise.name, schema: ListeningExerciseSchema },
      { name: TranscriptSegment.name, schema: TranscriptSegmentSchema },
      { name: BlankConfiguration.name, schema: BlankConfigurationSchema },
      { name: BlankDefinition.name, schema: BlankDefinitionSchema },
      { name: ListeningAttempt.name, schema: ListeningAttemptSchema },
      { name: ListeningBlankAttempt.name, schema: ListeningBlankAttemptSchema },
      { name: SpeakingExercise.name, schema: SpeakingExerciseSchema },
      { name: SpeakingAttempt.name, schema: SpeakingAttemptSchema },
      { name: WritingExercise.name, schema: WritingExerciseSchema },
      { name: WritingSubmission.name, schema: WritingSubmissionSchema },
      { name: WritingAiEvaluation.name, schema: WritingAiEvaluationSchema },
      { name: UserPracticeProfile.name, schema: UserPracticeProfileSchema },
      { name: UserGeneratedContent.name, schema: UserGeneratedContentSchema },
      { name: PracticeContentStat.name, schema: PracticeContentStatSchema },
      { name: UserDailyJournal.name, schema: UserDailyJournalSchema },
      { name: UserMistake.name, schema: UserMistakeSchema },
    ]),
    RedisModule,
    RabbitMQModule,
    OutboxModule,
  ],
  controllers: [PracticeServiceController],
  providers: [
    PracticeServiceService,
    PracticeSetService,
    SrsService,
    ListeningPracticeService,
    SpeakingPracticeService,
    WritingPracticeService,
    DailyJournalService,
    MistakeService,
    {
      provide: DiscoveryClientService,
      useFactory: (configService: ConfigService) => new DiscoveryClientService(configService, 'practice'),
      inject: [ConfigService],
    },
  ],
  exports: [
    PracticeServiceService,
    PracticeSetService,
    SrsService,
    ListeningPracticeService,
    SpeakingPracticeService,
    WritingPracticeService,
    DailyJournalService,
    MistakeService,
  ],
})
export class PracticeServiceModule {}
