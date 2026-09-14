// Module cấu hình các thành phần controllers, schemas và domain services cho vocabulary-service.

import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { VocabularyServiceController } from '@apps/vocabulary-service/src/vocabulary-service.controller';
import { VocabularyServiceService } from '@apps/vocabulary-service/src/vocabulary-service.service';
import { LexicalService } from '@apps/vocabulary-service/src/services/lexical.service';
import { GrammarService } from '@apps/vocabulary-service/src/services/grammar.service';
import { FlashcardService } from '@apps/vocabulary-service/src/services/flashcard.service';
import { VocabStudyService } from '@apps/vocabulary-service/src/services/vocab-study.service';
import { VocabularyIntegrationService } from '@apps/vocabulary-service/src/services/vocabulary-integration.service';
import { VocabularyIngestionService } from '@apps/vocabulary-service/src/services/vocabulary-ingestion.service';
import { IpaService } from '@apps/vocabulary-service/src/services/ipa.service';
import { configOptions } from '@libs/config/configuration';
import { VOCABULARY_SERVICE_CONFIG } from '@libs/config/ports.config';
import { DiscoveryClientService } from '@libs/config/src';
import { OutboxModule, RabbitMQModule, RedisModule } from '@libs/common/src';

import { LexicalItem, LexicalItemSchema } from '@apps/vocabulary-service/src/schemas/lexical-item.schema';
import { Meaning, MeaningSchema } from '@apps/vocabulary-service/src/schemas/meaning.schema';
import { ExampleSentence, ExampleSentenceSchema } from '@apps/vocabulary-service/src/schemas/example-sentence.schema';
import { IpaSymbol, IpaSymbolSchema } from '@apps/vocabulary-service/src/schemas/ipa-symbol.schema';
import { Topic, TopicSchema } from '@apps/vocabulary-service/src/schemas/topic.schema';
import { LexicalItemTopic, LexicalItemTopicSchema } from '@apps/vocabulary-service/src/schemas/lexical-item-topic.schema';
import { GrammarPoint, GrammarPointSchema } from '@apps/vocabulary-service/src/schemas/grammar-point.schema';
import { GrammarExample, GrammarExampleSchema } from '@apps/vocabulary-service/src/schemas/grammar-example.schema';
import { FlashcardDeck, FlashcardDeckSchema } from '@apps/vocabulary-service/src/schemas/flashcard-deck.schema';
import { Flashcard, FlashcardSchema } from '@apps/vocabulary-service/src/schemas/flashcard.schema';
import { FlashcardDeckCategory, FlashcardDeckCategorySchema } from '@apps/vocabulary-service/src/schemas/flashcard-deck-category.schema';
import { FlashcardDeckEnrollment, FlashcardDeckEnrollmentSchema } from '@apps/vocabulary-service/src/schemas/flashcard-deck-enrollment.schema';
import { UserVocabularyProgress, UserVocabularyProgressSchema } from '@apps/vocabulary-service/src/schemas/user-vocabulary-progress.schema';
import { ReviewSession, ReviewSessionSchema } from '@apps/vocabulary-service/src/schemas/review-session.schema';
import { ReviewSessionItem, ReviewSessionItemSchema } from '@apps/vocabulary-service/src/schemas/review-session-item.schema';
import { LexicalItemRelation, LexicalItemRelationSchema } from '@apps/vocabulary-service/src/schemas/lexical-item-relation.schema';
import { VocabularySearchHistory, VocabularySearchHistorySchema } from '@apps/vocabulary-service/src/schemas/vocabulary-search-history.schema';
import { UserLearningSetting, UserLearningSettingSchema } from '@apps/vocabulary-service/src/schemas/user-learning-setting.schema';

@Module({
  imports: [
    ConfigModule.forRoot({
      ...configOptions,
      load: [VOCABULARY_SERVICE_CONFIG],
    }),
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        uri: configService.getOrThrow<string>('mongo.uri'),
      }),
      inject: [ConfigService],
    }),
    MongooseModule.forFeature([
      { name: LexicalItem.name, schema: LexicalItemSchema },
      { name: Meaning.name, schema: MeaningSchema },
      { name: ExampleSentence.name, schema: ExampleSentenceSchema },
      { name: IpaSymbol.name, schema: IpaSymbolSchema },
      { name: Topic.name, schema: TopicSchema },
      { name: LexicalItemTopic.name, schema: LexicalItemTopicSchema },
      { name: GrammarPoint.name, schema: GrammarPointSchema },
      { name: GrammarExample.name, schema: GrammarExampleSchema },
      { name: FlashcardDeck.name, schema: FlashcardDeckSchema },
      { name: Flashcard.name, schema: FlashcardSchema },
      { name: FlashcardDeckCategory.name, schema: FlashcardDeckCategorySchema },
      { name: FlashcardDeckEnrollment.name, schema: FlashcardDeckEnrollmentSchema },
      { name: UserVocabularyProgress.name, schema: UserVocabularyProgressSchema },
      { name: ReviewSession.name, schema: ReviewSessionSchema },
      { name: ReviewSessionItem.name, schema: ReviewSessionItemSchema },
      { name: LexicalItemRelation.name, schema: LexicalItemRelationSchema },
      { name: VocabularySearchHistory.name, schema: VocabularySearchHistorySchema },
      { name: UserLearningSetting.name, schema: UserLearningSettingSchema },
    ]),
    RedisModule,
    RabbitMQModule,
    OutboxModule,
  ],
  controllers: [VocabularyServiceController],
  providers: [
    VocabularyServiceService,
    LexicalService,
    GrammarService,
    FlashcardService,
    VocabStudyService,
    VocabularyIntegrationService,
    VocabularyIngestionService,
    IpaService,
    {
      provide: DiscoveryClientService,
      useFactory: (configService: ConfigService) => new DiscoveryClientService(configService, 'vocabulary'),
      inject: [ConfigService],
    },
  ],
  exports: [
    VocabularyServiceService,
    LexicalService,
    GrammarService,
    FlashcardService,
    VocabStudyService,
    VocabularyIntegrationService,
    VocabularyIngestionService,
    IpaService,
  ],
})
export class VocabularyServiceModule {}
