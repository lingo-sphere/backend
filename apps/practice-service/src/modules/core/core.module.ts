// Module lõi của practice-service chứa schemas và services cho 4 kỹ năng.

import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { OutboxModule } from '@libs/common/src';
import { DiscoveryClientService } from '@libs/config/src';

// Core Practice
import { PracticeQuestion, PracticeQuestionSchema } from './schemas/practice-question.schema';
import { PracticeSession, PracticeSessionSchema } from './schemas/practice-session.schema';
import { PracticeAttempt, PracticeAttemptSchema } from './schemas/practice-attempt.schema';

// Reading
import { ReadingPassage, ReadingPassageSchema } from './schemas/reading-passage.schema';
import { ReadingQuestion, ReadingQuestionSchema } from './schemas/reading-question.schema';
import { ReadingAttempt, ReadingAttemptSchema } from './schemas/reading-attempt.schema';
import { ReadingPracticeService } from './services/reading-practice.service';

// Listening
import { ListeningExercise, ListeningExerciseSchema } from './schemas/listening-exercise.schema';
import { ListeningAttempt, ListeningAttemptSchema } from './schemas/listening-attempt.schema';
import { TranscriptSegment, TranscriptSegmentSchema } from './schemas/transcript-segment.schema';
import { BlankConfiguration, BlankConfigurationSchema } from './schemas/blank-configuration.schema';
import { BlankDefinition, BlankDefinitionSchema } from './schemas/blank-definition.schema';
import { ListeningBlankAttempt, ListeningBlankAttemptSchema } from './schemas/listening-blank-attempt.schema';
import { ListeningPracticeService } from './services/listening-practice.service';

// Speaking
import { SpeakingExercise, SpeakingExerciseSchema } from './schemas/speaking-exercise.schema';
import { SpeakingAttempt, SpeakingAttemptSchema } from './schemas/speaking-attempt.schema';
import { SpeakingPracticeService } from './services/speaking-practice.service';

// Writing
import { WritingExercise, WritingExerciseSchema } from './schemas/writing-exercise.schema';
import { WritingSubmission, WritingSubmissionSchema } from './schemas/writing-submission.schema';
import { WritingAiEvaluation, WritingAiEvaluationSchema } from './schemas/writing-ai-evaluation.schema';
import { WritingPracticeService } from './services/writing-practice.service';

// Daily Journal & User Content
import { UserDailyJournal, UserDailyJournalSchema } from './schemas/user-daily-journal.schema';
import { UserGeneratedContent, UserGeneratedContentSchema } from './schemas/user-generated-content.schema';
import { UserPracticeProfile, UserPracticeProfileSchema } from './schemas/user-practice-profile.schema';
import { DailyJournalService } from './services/daily-journal.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      // Core Practice
      { name: PracticeQuestion.name, schema: PracticeQuestionSchema },
      { name: PracticeSession.name, schema: PracticeSessionSchema },
      { name: PracticeAttempt.name, schema: PracticeAttemptSchema },

      // Reading
      { name: ReadingPassage.name, schema: ReadingPassageSchema },
      { name: ReadingQuestion.name, schema: ReadingQuestionSchema },
      { name: ReadingAttempt.name, schema: ReadingAttemptSchema },

      // Listening
      { name: ListeningExercise.name, schema: ListeningExerciseSchema },
      { name: ListeningAttempt.name, schema: ListeningAttemptSchema },
      { name: TranscriptSegment.name, schema: TranscriptSegmentSchema },
      { name: BlankConfiguration.name, schema: BlankConfigurationSchema },
      { name: BlankDefinition.name, schema: BlankDefinitionSchema },
      { name: ListeningBlankAttempt.name, schema: ListeningBlankAttemptSchema },

      // Speaking
      { name: SpeakingExercise.name, schema: SpeakingExerciseSchema },
      { name: SpeakingAttempt.name, schema: SpeakingAttemptSchema },

      // Writing
      { name: WritingExercise.name, schema: WritingExerciseSchema },
      { name: WritingSubmission.name, schema: WritingSubmissionSchema },
      { name: WritingAiEvaluation.name, schema: WritingAiEvaluationSchema },

      // Daily Journal & User Content
      { name: UserDailyJournal.name, schema: UserDailyJournalSchema },
      { name: UserGeneratedContent.name, schema: UserGeneratedContentSchema },
      { name: UserPracticeProfile.name, schema: UserPracticeProfileSchema },
    ]),
    OutboxModule,
    ConfigModule,
  ],
  providers: [
    ReadingPracticeService,
    ListeningPracticeService,
    SpeakingPracticeService,
    WritingPracticeService,
    DailyJournalService,
    {
      provide: DiscoveryClientService,
      useFactory: (configService: ConfigService) => new DiscoveryClientService(configService, 'practice'),
      inject: [ConfigService],
    },
  ],
  exports: [
    ReadingPracticeService,
    ListeningPracticeService,
    SpeakingPracticeService,
    WritingPracticeService,
    DailyJournalService,
    DiscoveryClientService,
    MongooseModule,
  ],
})
export class CoreModule { }
