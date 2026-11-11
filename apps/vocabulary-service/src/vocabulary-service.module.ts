import { VocabularyPackageService } from './services/vocabulary-package.service';
// Module cấu hình các thành phần controllers, schemas và domain services cho vocabulary-service.

import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { VocabularyServiceController } from '@apps/vocabulary-service/src/vocabulary-service.controller';
import { VocabularyServiceService } from '@apps/vocabulary-service/src/vocabulary-service.service';
import { LexicalService } from '@apps/vocabulary-service/src/services/lexical.service';
import { GrammarService } from '@apps/vocabulary-service/src/services/grammar.service';
import { FlashcardService } from '@apps/vocabulary-service/src/services/flashcard.service';
import { VocabStudyService } from '@apps/vocabulary-service/src/services/vocab-study.service';
import { IpaService } from '@apps/vocabulary-service/src/services/ipa.service';
import { configOptions } from '@libs/config/configuration';
import { VOCABULARY_SERVICE_CONFIG } from '@libs/config/ports.config';
import { DiscoveryClientService } from '@libs/config/src';
import {
  InternalSecretGuard,
  OutboxModule,
  RabbitMQModule,
  RedisModule,
  BetterStackModule,
} from '@libs/common/src';

// Schemas
import {
  Vocabulary,
  VocabularySchema,
} from '@apps/vocabulary-service/src/schemas/vocabulary.schema';
import {
  IpaSymbol,
  IpaSymbolSchema,
} from '@apps/vocabulary-service/src/schemas/ipa-symbol.schema';
import {
  Topic,
  TopicSchema,
} from '@apps/vocabulary-service/src/schemas/topic.schema';
import {
  LexicalItemTopic,
  LexicalItemTopicSchema,
} from '@apps/vocabulary-service/src/schemas/lexical-item-topic.schema';
import {
  GrammarPoint,
  GrammarPointSchema,
} from '@apps/vocabulary-service/src/schemas/grammar-point.schema';
import {
  GrammarExample,
  GrammarExampleSchema,
} from '@apps/vocabulary-service/src/schemas/grammar-example.schema';
import {
  FlashcardDeck,
  FlashcardDeckSchema,
} from '@apps/vocabulary-service/src/schemas/flashcard-deck.schema';
import {
  Flashcard,
  FlashcardSchema,
} from '@apps/vocabulary-service/src/schemas/flashcard.schema';
import {
  FlashcardDeckCategory,
  FlashcardDeckCategorySchema,
} from '@apps/vocabulary-service/src/schemas/flashcard-deck-category.schema';
import {
  FlashcardDeckEnrollment,
  FlashcardDeckEnrollmentSchema,
} from '@apps/vocabulary-service/src/schemas/flashcard-deck-enrollment.schema';
import {
  UserVocabularyProgress,
  UserVocabularyProgressSchema,
} from '@apps/vocabulary-service/src/schemas/user-vocabulary-progress.schema';
import {
  ReviewSession,
  ReviewSessionSchema,
} from '@apps/vocabulary-service/src/schemas/review-session.schema';
import {
  ReviewSessionItem,
  ReviewSessionItemSchema,
} from '@apps/vocabulary-service/src/schemas/review-session-item.schema';
import {
  LexicalItemRelation,
  LexicalItemRelationSchema,
} from '@apps/vocabulary-service/src/schemas/lexical-item-relation.schema';
import {
  VocabularySearchHistory,
  VocabularySearchHistorySchema,
} from '@apps/vocabulary-service/src/schemas/vocabulary-search-history.schema';
import {
  UserLearningSetting,
  UserLearningSettingSchema,
} from '@apps/vocabulary-service/src/schemas/user-learning-setting.schema';
import {
  UserVocabularyItem,
  UserVocabularyItemSchema,
} from '@apps/vocabulary-service/src/schemas/user-vocabulary-item.schema';
import {
  UserWrongWord,
  UserWrongWordSchema,
} from '@apps/vocabulary-service/src/schemas/user-wrong-word.schema';
import {
  ToeicTip,
  ToeicTipSchema,
} from '@apps/vocabulary-service/src/schemas/toeic-tip.schema';

// Services
import { UserVocabularyItemService } from '@apps/vocabulary-service/src/services/user-vocabulary-item.service';
import { IndexInitializationService } from '@apps/vocabulary-service/src/services/index-initialization.service';
import { AnswerNormalizerService } from '@apps/vocabulary-service/src/services/answer-normalizer.service';
import { AnswerEvaluatorService } from '@apps/vocabulary-service/src/services/answer-evaluator.service';
import { DistractorEngineService } from '@apps/vocabulary-service/src/services/distractor-engine.service';
import { SrsSchedulerService } from '@apps/vocabulary-service/src/services/srs-scheduler.service';
import { ScaffoldingSelectorService } from '@apps/vocabulary-service/src/services/scaffolding-selector.service';
import { UserWrongWordService } from '@apps/vocabulary-service/src/services/user-wrong-word.service';
import { LearningEngineService } from '@apps/vocabulary-service/src/services/learning-engine.service';
import { VocabularyDashboardService } from '@apps/vocabulary-service/src/services/vocabulary-dashboard.service';
import { ToeicTipService } from '@apps/vocabulary-service/src/services/toeic-tip.service';

@Module({
  imports: [
    BetterStackModule,
    ConfigModule.forRoot({
      ...configOptions,
      load: [VOCABULARY_SERVICE_CONFIG],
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
      { name: Vocabulary.name, schema: VocabularySchema },
      { name: IpaSymbol.name, schema: IpaSymbolSchema },
      { name: Topic.name, schema: TopicSchema },
      { name: LexicalItemTopic.name, schema: LexicalItemTopicSchema },
      { name: GrammarPoint.name, schema: GrammarPointSchema },
      { name: GrammarExample.name, schema: GrammarExampleSchema },
      { name: FlashcardDeck.name, schema: FlashcardDeckSchema },
      { name: Flashcard.name, schema: FlashcardSchema },
      { name: FlashcardDeckCategory.name, schema: FlashcardDeckCategorySchema },
      {
        name: FlashcardDeckEnrollment.name,
        schema: FlashcardDeckEnrollmentSchema,
      },
      {
        name: UserVocabularyProgress.name,
        schema: UserVocabularyProgressSchema,
      },
      { name: ReviewSession.name, schema: ReviewSessionSchema },
      { name: ReviewSessionItem.name, schema: ReviewSessionItemSchema },
      { name: LexicalItemRelation.name, schema: LexicalItemRelationSchema },
      {
        name: VocabularySearchHistory.name,
        schema: VocabularySearchHistorySchema,
      },
      { name: UserLearningSetting.name, schema: UserLearningSettingSchema },
      { name: UserVocabularyItem.name, schema: UserVocabularyItemSchema },
      { name: UserWrongWord.name, schema: UserWrongWordSchema },
      { name: ToeicTip.name, schema: ToeicTipSchema },
    ]),
    RedisModule,
    RabbitMQModule,
    OutboxModule,
  ],
  controllers: [VocabularyServiceController],
  providers: [
    VocabularyServiceService,
    VocabularyPackageService,
    LexicalService,
    GrammarService,
    ToeicTipService,
    FlashcardService,
    VocabStudyService,
    IpaService,
    UserVocabularyItemService,
    IndexInitializationService,
    AnswerNormalizerService,
    AnswerEvaluatorService,
    DistractorEngineService,
    SrsSchedulerService,
    ScaffoldingSelectorService,
    UserWrongWordService,
    LearningEngineService,
    VocabularyDashboardService,
    {
      provide: APP_GUARD,
      useClass: InternalSecretGuard,
    },
    {
      provide: DiscoveryClientService,
      useFactory: (configService: ConfigService) =>
        new DiscoveryClientService(configService, 'vocabulary'),
      inject: [ConfigService],
    },
  ],
  exports: [
    VocabularyServiceService,
    LexicalService,
    GrammarService,
    ToeicTipService,
    FlashcardService,
    VocabStudyService,
    IpaService,
    UserVocabularyItemService,
    UserWrongWordService,
    LearningEngineService,
    VocabularyDashboardService,
  ],
})
export class VocabularyServiceModule { }
