import { PracticeDailyLimitService } from './services/practice-daily-limit.service';
import { IndependentGradingModule } from '@libs/common/src/independent-grading/independent-grading.module';
import { SubmittedRecordingsController } from './submitted-recordings.controller';
import { PracticeMetricsService } from './services/practice-metrics.service';
import { DashboardDiagnosisService } from './services/dashboard-diagnosis.service';
import { PracticeGradingJobsService } from './services/practice-grading-jobs.service';
import { PracticeGradingJobsController } from './practice-grading-jobs.controller';
import { VocabularyStatsConsumer } from './services/vocabulary-stats.consumer';
import { ReadingSessionsService } from './services/reading-sessions.service';
import { ReadingExplanationService } from './services/reading-explanation.service';
import { ReadingExplanationConsumer } from './services/reading-explanation.consumer';
/**
 * @file core.module.ts
 * =============================================================================
 * CORE MODULE - Practice Service
 * =============================================================================
 *
 * ENGLISH:
 *   Core module containing schemas and services for practice.
 *   Manages: PracticeItem (unified), ReadingPassage, Listening/Speaking/Writing exercises.
 *
 * VIETNAMESE:
 *   Module lõi chứa schemas và services cho practice.
 *   Quản lý: PracticeItem (thống nhất), ReadingPassage, các bài tập nghe/nói/viết.
 *
 * SCHEMA CHANGES:
 *   - PracticeItem REPLACES: PracticeQuestion + ReadingQuestion
 *   - SpeakingExercise: Giữ nguyên (Task, không phải Item)
 *   - WritingExercise: Giữ nguyên (Task, không phải Item)
 *
 * =============================================================================
 */

import { Module, forwardRef } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { DiscoveryClientService } from '@libs/config/src';
import { MongooseModule } from '@nestjs/mongoose';
import { HttpModule } from '@nestjs/axios';
import { OutboxModule, RedisModule } from '@libs/common/src';
import { JwtStrategy } from '@libs/common/src/strategies/jwt.strategy';

import { PracticeSubmissionReviewController } from '@apps/practice-service/src/modules/core/practice-submission-review.controller';
import { PracticeSubmissionReviewService } from '@apps/practice-service/src/modules/core/services/practice-submission-review.service';
import {
  WritingGradingRequest,
  WritingGradingRequestSchema,
} from '@apps/practice-service/src/modules/core/schemas/writing-grading-request.schema';
import {
  SpeakingGradingRequest,
  SpeakingGradingRequestSchema,
} from '@apps/practice-service/src/modules/core/schemas/speaking-grading-request.schema';
import { WritingSrsController } from '@apps/practice-service/src/modules/core/writing-srs.controller';
import { WritingSrsService } from '@apps/practice-service/src/modules/core/services/writing-srs.service';
import {
  WritingLearningEvidence,
  WritingLearningEvidenceSchema,
  WritingReviewSession,
  WritingReviewSessionSchema,
} from '@apps/practice-service/src/modules/core/schemas/writing-learning.schema';
import {
  SpacedRepetitionSchedule,
  SpacedRepetitionScheduleSchema,
} from '@apps/practice-service/src/modules/srs/schemas/spaced-repetition-schedule.schema';
import { SrsModule } from '@apps/practice-service/src/modules/srs/srs.module';
import { ListeningProgressController } from '@apps/practice-service/src/modules/core/listening-progress.controller';
import { ListeningProgressService } from '@apps/practice-service/src/modules/core/services/listening-progress.service';

import {
  PracticeItem,
  PracticeItemSchema,
} from '@apps/practice-service/src/modules/core/schemas/practice-item.schema';
import {
  PracticeSession,
  PracticeSessionSchema,
} from '@apps/practice-service/src/modules/core/schemas/practice-session.schema';
import {
  PracticeAttempt,
  PracticeAttemptSchema,
} from '@apps/practice-service/src/modules/core/schemas/practice-attempt.schema';
import {
  GrammarKnowledge,
  GrammarKnowledgeSchema,
} from '@apps/practice-service/src/modules/taxonomy/schemas/grammar-knowledge.schema';

import {
  ReadingPassage,
  ReadingPassageSchema,
} from '@apps/practice-service/src/modules/core/schemas/reading-passage.schema';
import {
  ReadingAttempt,
  ReadingAttemptSchema,
} from '@apps/practice-service/src/modules/core/schemas/reading-attempt.schema';
import {
  ReadingAIExplanation,
  ReadingAIExplanationSchema,
} from '@apps/practice-service/src/modules/core/schemas/reading-ai-explanation.schema';
import { ReadingPracticeService } from '@apps/practice-service/src/modules/core/services/reading-practice.service';

import {
  ListeningExercise,
  ListeningExerciseSchema,
} from '@apps/practice-service/src/modules/core/schemas/listening-exercise.schema';
import {
  ListeningAttempt,
  ListeningAttemptSchema,
} from '@apps/practice-service/src/modules/core/schemas/listening-attempt.schema';
import {
  ListeningQuestionResponse,
  ListeningQuestionResponseSchema,
} from '@apps/practice-service/src/modules/core/schemas/listening-question-response.schema';
import {
  ListeningConversation,
  ListeningConversationSchema,
} from '@apps/practice-service/src/modules/core/schemas/listening-conversation.schema';
import {
  ListeningTalk,
  ListeningTalkSchema,
} from '@apps/practice-service/src/modules/core/schemas/listening-talk.schema';
import {
  ListeningPartAttempt,
  ListeningPartAttemptSchema,
} from '@apps/practice-service/src/modules/core/schemas/listening-part-attempt.schema';
import {
  TranscriptSegment,
  TranscriptSegmentSchema,
} from '@apps/practice-service/src/modules/core/schemas/transcript-segment.schema';
import {
  BlankConfiguration,
  BlankConfigurationSchema,
} from '@apps/practice-service/src/modules/core/schemas/blank-configuration.schema';
import {
  BlankDefinition,
  BlankDefinitionSchema,
} from '@apps/practice-service/src/modules/core/schemas/blank-definition.schema';
import {
  ListeningBlankAttempt,
  ListeningBlankAttemptSchema,
} from '@apps/practice-service/src/modules/core/schemas/listening-blank-attempt.schema';
import { ListeningPracticeService } from '@apps/practice-service/src/modules/core/services/listening-practice.service';
import { ListeningSessionService } from '@apps/practice-service/src/modules/core/services/listening-session.service';
import { ListeningPart1Service } from '@apps/practice-service/src/modules/core/services/listening-part1.service';
import { ListeningPart2Service } from '@apps/practice-service/src/modules/core/services/listening-part2.service';
import { ListeningPart3Service } from '@apps/practice-service/src/modules/core/services/listening-part3.service';
import { ListeningPart4Service } from '@apps/practice-service/src/modules/core/services/listening-part4.service';
import { ListeningDictationService } from '@apps/practice-service/src/modules/core/services/listening-dictation.service';
import { GrammarPracticeService } from '@apps/practice-service/src/modules/core/services/grammar-practice.service';

import {
  ListeningDictation,
  ListeningDictationSchema,
} from '@apps/practice-service/src/modules/core/schemas/dictation.schema';
import {
  DictationSegment,
  DictationSegmentSchema,
} from '@apps/practice-service/src/modules/core/schemas/dictation-segment.schema';
import {
  DictationAttempt,
  DictationAttemptSchema,
} from '@apps/practice-service/src/modules/core/schemas/dictation-attempt.schema';

import {
  SpeakingExercise,
  SpeakingExerciseSchema,
} from '@apps/practice-service/src/modules/core/schemas/speaking-exercise.schema';
import {
  SpeakingAttempt,
  SpeakingAttemptSchema,
} from '@apps/practice-service/src/modules/core/schemas/speaking-attempt.schema';
import {
  SpeakingAnalysis,
  SpeakingAnalysisSchema,
} from '@apps/practice-service/src/modules/core/schemas/speaking-analysis.schema';
import {
  UserSpeakingProfile,
  UserSpeakingProfileSchema,
} from '@apps/practice-service/src/modules/core/schemas/user-speaking-profile.schema';
import { SpeakingPracticeService } from '@apps/practice-service/src/modules/core/services/speaking-practice.service';
import { SpeakingVocabularyService } from './services/speaking-vocabulary.service';
import { SpeakingGrammarService } from './services/speaking-grammar.service';

import {
  WritingExercise,
  WritingExerciseSchema,
} from '@apps/practice-service/src/modules/core/schemas/writing-exercise.schema';
import {
  WritingSubmission,
  WritingSubmissionSchema,
} from '@apps/practice-service/src/modules/core/schemas/writing-submission.schema';
import { WritingPracticeService } from '@apps/practice-service/src/modules/core/services/writing-practice.service';

import {
  PronunciationAttempt,
  PronunciationAttemptSchema,
} from '@apps/practice-service/src/modules/pronunciation/schemas/pronunciation-attempt.schema';

import {
  UserPracticeProfile,
  UserPracticeProfileSchema,
} from '@apps/practice-service/src/modules/core/schemas/user-practice-profile.schema';
import { UserPracticeProfileService } from '@apps/practice-service/src/modules/core/services/user-practice-profile.service';
import { UserSpeakingProfileService } from '@apps/practice-service/src/modules/core/services/user-speaking-profile.service';
import {
  UserSkillDaily,
  UserSkillDailySchema,
} from '@apps/practice-service/src/modules/core/schemas/user-skill-daily.schema';
import { UserSkillDailyService } from '@apps/practice-service/src/modules/core/services/user-skill-daily.service';
import {
  UserWeakness,
  UserWeaknessSchema,
} from '@apps/practice-service/src/modules/core/schemas/user-weakness.schema';
import { UserWeaknessService } from '@apps/practice-service/src/modules/core/services/user-weakness.service';
import { PracticeAnalyticsService } from '@apps/practice-service/src/modules/core/services/practice-analytics.service';
import { CrossSkillInsightsService } from '@apps/practice-service/src/modules/core/services/cross-skill-insights.service';
import { DatabaseSyncService } from '@apps/practice-service/src/modules/core/services/database-sync.service';

import { MistakesModule } from '@apps/practice-service/src/modules/mistakes/mistakes.module';
import { TaxonomyModule } from '@apps/practice-service/src/modules/taxonomy/taxonomy.module';
import { ListeningAdminController } from '@apps/practice-service/src/modules/core/listening-admin.controller';
import { GrammarAdminController } from '@apps/practice-service/src/modules/core/grammar-admin.controller';
import { GrammarAdminService } from '@apps/practice-service/src/modules/core/services/grammar-admin.service';
import { ReadingAdminController } from '@apps/practice-service/src/modules/core/reading-admin.controller';
import { ReadingAdminService } from '@apps/practice-service/src/modules/core/services/reading-admin.service';
import { WritingAdminController } from '@apps/practice-service/src/modules/core/writing-admin.controller';
import { WritingAdminService } from '@apps/practice-service/src/modules/core/services/writing-admin.service';
import { SpeakingAdminController } from '@apps/practice-service/src/modules/core/speaking-admin.controller';
import { SpeakingAdminService } from '@apps/practice-service/src/modules/core/services/speaking-admin.service';
import { ListeningAdminService } from '@apps/practice-service/src/modules/core/services/listening-admin.service';

@Module({
  imports: [
    IndependentGradingModule,
    MongooseModule.forFeature([
      { name: PracticeItem.name, schema: PracticeItemSchema },
      { name: PracticeSession.name, schema: PracticeSessionSchema },
      { name: PracticeAttempt.name, schema: PracticeAttemptSchema },
      { name: GrammarKnowledge.name, schema: GrammarKnowledgeSchema },
      { name: ReadingPassage.name, schema: ReadingPassageSchema },
      { name: ReadingAttempt.name, schema: ReadingAttemptSchema },
      { name: ReadingAIExplanation.name, schema: ReadingAIExplanationSchema },
      { name: ListeningExercise.name, schema: ListeningExerciseSchema },
      { name: ListeningAttempt.name, schema: ListeningAttemptSchema },
      {
        name: ListeningQuestionResponse.name,
        schema: ListeningQuestionResponseSchema,
      },
      { name: ListeningConversation.name, schema: ListeningConversationSchema },
      { name: ListeningTalk.name, schema: ListeningTalkSchema },
      { name: ListeningPartAttempt.name, schema: ListeningPartAttemptSchema },
      { name: TranscriptSegment.name, schema: TranscriptSegmentSchema },
      { name: BlankConfiguration.name, schema: BlankConfigurationSchema },
      { name: BlankDefinition.name, schema: BlankDefinitionSchema },
      { name: ListeningBlankAttempt.name, schema: ListeningBlankAttemptSchema },
      { name: ListeningDictation.name, schema: ListeningDictationSchema },
      { name: DictationSegment.name, schema: DictationSegmentSchema },
      { name: DictationAttempt.name, schema: DictationAttemptSchema },
      { name: SpeakingExercise.name, schema: SpeakingExerciseSchema },
      { name: SpeakingAttempt.name, schema: SpeakingAttemptSchema },
      {
        name: SpeakingGradingRequest.name,
        schema: SpeakingGradingRequestSchema,
      },
      { name: SpeakingAnalysis.name, schema: SpeakingAnalysisSchema },
      { name: UserSpeakingProfile.name, schema: UserSpeakingProfileSchema },
      { name: WritingExercise.name, schema: WritingExerciseSchema },
      { name: WritingSubmission.name, schema: WritingSubmissionSchema },
      { name: WritingGradingRequest.name, schema: WritingGradingRequestSchema },
      {
        name: WritingLearningEvidence.name,
        schema: WritingLearningEvidenceSchema,
      },
      { name: WritingReviewSession.name, schema: WritingReviewSessionSchema },
      {
        name: SpacedRepetitionSchedule.name,
        schema: SpacedRepetitionScheduleSchema,
      },
      { name: PronunciationAttempt.name, schema: PronunciationAttemptSchema },
      { name: UserPracticeProfile.name, schema: UserPracticeProfileSchema },
      { name: UserSkillDaily.name, schema: UserSkillDailySchema },
      { name: UserWeakness.name, schema: UserWeaknessSchema },
    ]),
    OutboxModule,
    RedisModule,
    ConfigModule,
    HttpModule.register({
      timeout: 60000,
      maxRedirects: 5,
    }),
    TaxonomyModule,
    forwardRef(() => MistakesModule),
    forwardRef(() => SrsModule),
  ],
  controllers: [SubmittedRecordingsController, PracticeGradingJobsController,
    PracticeSubmissionReviewController,
    WritingSrsController,
    ListeningProgressController,
    ListeningAdminController,
    SpeakingAdminController,
    WritingAdminController,
    ReadingAdminController,
    GrammarAdminController,
  ],
  providers: [PracticeDailyLimitService, PracticeMetricsService, DashboardDiagnosisService, PracticeGradingJobsService,
    SpeakingVocabularyService,
    SpeakingGrammarService,
    VocabularyStatsConsumer,
    JwtStrategy,
    PracticeSubmissionReviewService,
    ListeningProgressService,
    ListeningAdminService,
    SpeakingAdminService,
    WritingAdminService,
    ReadingAdminService,
    GrammarAdminService,
    // Practice Services
    ReadingPracticeService,
    ReadingSessionsService,
    ReadingExplanationService,
    ReadingExplanationConsumer,
    ListeningPracticeService,
    ListeningSessionService,
    ListeningPart1Service,
    ListeningPart2Service,
    ListeningPart3Service,
    ListeningPart4Service,
    ListeningDictationService,
    GrammarPracticeService,
    SpeakingPracticeService,
    WritingPracticeService,
    UserPracticeProfileService,
    UserSpeakingProfileService,
    UserSkillDailyService,
    UserWeaknessService,
    PracticeAnalyticsService,
    CrossSkillInsightsService,
    DatabaseSyncService,
    WritingSrsService,
    {
      provide: DiscoveryClientService,
      useFactory: (configService: ConfigService) =>
        new DiscoveryClientService(configService, 'practice'),
      inject: [ConfigService],
    },
  ],
  exports: [PracticeDailyLimitService,
    PracticeMetricsService,
    SpeakingVocabularyService,
    SpeakingGrammarService,
    MongooseModule,
    VocabularyStatsConsumer,
    // Practice Services
    ReadingSessionsService,
    ReadingExplanationService,
    ReadingPracticeService,
    ListeningPracticeService,
    ListeningSessionService,
    ListeningPart1Service,
    ListeningPart2Service,
    ListeningPart3Service,
    ListeningPart4Service,
    ListeningDictationService,
    GrammarPracticeService,
    SpeakingPracticeService,
    WritingPracticeService,
    UserPracticeProfileService,
    UserSpeakingProfileService,
    UserSkillDailyService,
    UserWeaknessService,
    PracticeAnalyticsService,
    CrossSkillInsightsService,
    DatabaseSyncService,
    GrammarAdminService,
    ReadingAdminService,
    WritingAdminService,
    SpeakingAdminService,
    ListeningAdminService,
    PracticeSubmissionReviewService,
    WritingSrsService,
    ListeningProgressService,
    DiscoveryClientService,
  ],
})
export class CoreModule {}
