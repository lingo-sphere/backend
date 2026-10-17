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
import { MongooseModule } from '@nestjs/mongoose';
import { HttpModule } from '@nestjs/axios';
import { OutboxModule, RedisModule } from '@libs/common/src';
import { DiscoveryClientService } from '@libs/config/src';

// Core Practice - UNIFIED
import { PracticeItem, PracticeItemSchema } from './schemas/practice-item.schema';
import { PracticeSession, PracticeSessionSchema } from './schemas/practice-session.schema';
import { PracticeAttempt, PracticeAttemptSchema } from './schemas/practice-attempt.schema';
import { GrammarKnowledge, GrammarKnowledgeSchema } from '../taxonomy/schemas/grammar-knowledge.schema';

// Reading
import { ReadingPassage, ReadingPassageSchema } from './schemas/reading-passage.schema';
import { ReadingAttempt, ReadingAttemptSchema } from './schemas/reading-attempt.schema';
import { ReadingAIExplanation, ReadingAIExplanationSchema } from './schemas/reading-ai-explanation.schema';
import { ReadingPracticeService } from './services/reading-practice.service';

// Listening
import { ListeningExercise, ListeningExerciseSchema } from './schemas/listening-exercise.schema';
import { ListeningAttempt, ListeningAttemptSchema } from './schemas/listening-attempt.schema';
import { TranscriptSegment, TranscriptSegmentSchema } from './schemas/transcript-segment.schema';
import { BlankConfiguration, BlankConfigurationSchema } from './schemas/blank-configuration.schema';
import { BlankDefinition, BlankDefinitionSchema } from './schemas/blank-definition.schema';
import { ListeningBlankAttempt, ListeningBlankAttemptSchema } from './schemas/listening-blank-attempt.schema';
import { ListeningPracticeService } from './services/listening-practice.service';
import { ListeningSessionService } from './services/listening-session.service';
import { GrammarPracticeService } from './services/grammar-practice.service';

// Speaking (Task - not Item)
import { SpeakingExercise, SpeakingExerciseSchema } from './schemas/speaking-exercise.schema';
import { SpeakingAttempt, SpeakingAttemptSchema } from './schemas/speaking-attempt.schema';
import { SpeakingAnalysis, SpeakingAnalysisSchema } from './schemas/speaking-analysis.schema';
import { UserSpeakingProfile, UserSpeakingProfileSchema } from './schemas/user-speaking-profile.schema';
import { SpeakingPracticeService } from './services/speaking-practice.service';

// Writing (Task - not Item)
import { WritingExercise, WritingExerciseSchema } from './schemas/writing-exercise.schema';
import { WritingSubmission, WritingSubmissionSchema } from './schemas/writing-submission.schema';
import { WritingAiEvaluation, WritingAiEvaluationSchema } from './schemas/writing-ai-evaluation.schema';
import { WritingPracticeService } from './services/writing-practice.service';

// Pronunciation
import { PronunciationAttempt, PronunciationAttemptSchema } from '../pronunciation/schemas/pronunciation-attempt.schema';

// User Content
import { UserGeneratedContent, UserGeneratedContentSchema } from './schemas/user-generated-content.schema';
import { UserPracticeProfile, UserPracticeProfileSchema } from './schemas/user-practice-profile.schema';
import { UserPracticeProfileService } from './services/user-practice-profile.service';
import { UserSpeakingProfileService } from './services/user-speaking-profile.service';
import { UserSkillDaily, UserSkillDailySchema } from './schemas/user-skill-daily.schema';
import { UserSkillDailyService } from './services/user-skill-daily.service';
import { UserWeakness, UserWeaknessSchema } from './schemas/user-weakness.schema';
import { UserWeaknessService } from './services/user-weakness.service';
import { PracticeAnalyticsService } from './services/practice-analytics.service';
import { CrossSkillInsightsService } from './services/cross-skill-insights.service';
import { DatabaseSyncService } from './services/database-sync.service';

import { MistakesModule } from '../mistakes/mistakes.module';
import { TaxonomyModule } from '../taxonomy/taxonomy.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      // ================================================================
      // UNIFIED PRACTICE ITEM (replaces PracticeQuestion + ReadingQuestion)
      // ================================================================
      { name: PracticeItem.name, schema: PracticeItemSchema },

      // Core Session & Attempt
      { name: PracticeSession.name, schema: PracticeSessionSchema },
      { name: PracticeAttempt.name, schema: PracticeAttemptSchema },
      { name: GrammarKnowledge.name, schema: GrammarKnowledgeSchema },

      // ================================================================
      // READING (Passage kept separate, questions in PracticeItem)
      // ================================================================
      { name: ReadingPassage.name, schema: ReadingPassageSchema },
      { name: ReadingAttempt.name, schema: ReadingAttemptSchema },
      { name: ReadingAIExplanation.name, schema: ReadingAIExplanationSchema },

      // ================================================================
      // LISTENING
      // ================================================================
      { name: ListeningExercise.name, schema: ListeningExerciseSchema },
      { name: ListeningAttempt.name, schema: ListeningAttemptSchema },
      { name: TranscriptSegment.name, schema: TranscriptSegmentSchema },
      { name: BlankConfiguration.name, schema: BlankConfigurationSchema },
      { name: BlankDefinition.name, schema: BlankDefinitionSchema },
      { name: ListeningBlankAttempt.name, schema: ListeningBlankAttemptSchema },

      // ================================================================
      // SPEAKING (Task - not Item) & Analytics
      // ================================================================
      { name: SpeakingExercise.name, schema: SpeakingExerciseSchema },
      { name: SpeakingAttempt.name, schema: SpeakingAttemptSchema },
      { name: SpeakingAnalysis.name, schema: SpeakingAnalysisSchema },
      { name: UserSpeakingProfile.name, schema: UserSpeakingProfileSchema },

      // ================================================================
      // WRITING (Task - not Item)
      // ================================================================
      { name: WritingExercise.name, schema: WritingExerciseSchema },
      { name: WritingSubmission.name, schema: WritingSubmissionSchema },
      { name: WritingAiEvaluation.name, schema: WritingAiEvaluationSchema },

      // ================================================================
      // PRONUNCIATION
      // ================================================================
      { name: PronunciationAttempt.name, schema: PronunciationAttemptSchema },

      // ================================================================
      // USER PRACTICE PROFILE (Restructured)
      // ================================================================
      { name: UserGeneratedContent.name, schema: UserGeneratedContentSchema },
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
  ],
  providers: [
    // Practice Services
    ReadingPracticeService,
    ListeningPracticeService,
    ListeningSessionService,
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

    // Discovery
    {
      provide: DiscoveryClientService,
      useFactory: (configService: ConfigService) =>
        new DiscoveryClientService(configService, 'practice'),
      inject: [ConfigService],
    },
  ],
  exports: [
    // Practice Services
    ReadingPracticeService,
    ListeningPracticeService,
    ListeningSessionService,
    GrammarPracticeService,
    SpeakingPracticeService,
    WritingPracticeService,
    UserPracticeProfileService,
    UserSpeakingProfileService,
    UserSkillDailyService,
    UserWeaknessService,
    PracticeAnalyticsService,
    CrossSkillInsightsService,

    // Discovery
    DiscoveryClientService,

    // Mongoose for cross-module references
    MongooseModule,
  ],
})
export class CoreModule { }
