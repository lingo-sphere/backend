// Module cấu hình các thành phần controllers, providers và consumers cho dịch vụ ai-service.

import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { MongooseModule } from '@nestjs/mongoose';
import { configOptions } from '@libs/config/configuration';
import { AI_SERVICE_CONFIG } from '@libs/config/ports.config';
import { DiscoveryClientService } from '@libs/config/src';
import { IdempotencyModule, InternalSecretGuard, RabbitMQModule, RedisModule, BetterStackModule } from '@libs/common/src';
import { AiQuotaConsumer } from '@apps/ai-service/src/services/ai-quota.consumer';

import { AiSetting, AiSettingSchema } from '@apps/ai-service/src/schemas/ai-setting.schema';
import { AiModel, AiModelSchema } from '@apps/ai-service/src/schemas/ai-model.schema';
import { AiPrompt, AiPromptSchema } from '@apps/ai-service/src/schemas/ai-prompt.schema';
import { AiEvaluationResult, AiEvaluationResultSchema } from '@apps/ai-service/src/schemas/ai-evaluation-result.schema';
import { AiResponseFeedback, AiResponseFeedbackSchema } from '@apps/ai-service/src/schemas/ai-response-feedback.schema';
import { AiRecommendation, AiRecommendationSchema } from '@apps/ai-service/src/schemas/ai-recommendation.schema';
import {
  AiTranslationMemory,
  AiTranslationMemorySchema,
  AiTranslationSession,
  AiTranslationSessionSchema,
} from '@apps/ai-service/src/schemas/ai-translation.schema';
import { AiChatSession, AiChatSessionSchema } from '@apps/ai-service/src/schemas/ai-chat-session.schema';
import { AiChatMessage, AiChatMessageSchema } from '@apps/ai-service/src/schemas/ai-chat-message.schema';
import { UserLearningProfile, UserLearningProfileSchema } from '@apps/ai-service/src/schemas/user-learning-profile.schema';
import { UserConversationContext, UserConversationContextSchema } from '@apps/ai-service/src/schemas/user-conversation-context.schema';
import { AiCache, AiCacheSchema } from '@apps/ai-service/src/schemas/ai-cache.schema';
import { AiUsageLog, AiUsageLogSchema, AiUsageSummary, AiUsageSummarySchema } from '@apps/ai-service/src/schemas/ai-usage.schema';
import {
  AiPremiumAccessLog,
  AiPremiumAccessLogSchema,
  AiQuotaAlert,
  AiQuotaAlertSchema,
  AiUserQuota,
  AiUserQuotaSchema,
} from '@apps/ai-service/src/schemas/ai-user-quota.schema';
import {
  AdminAiAudit,
  AdminAiAuditSchema,
  AiContentFlag,
  AiContentFlagSchema,
  AiError,
  AiErrorSchema,
  UserAiInteraction,
  UserAiInteractionSchema,
} from '@apps/ai-service/src/schemas/ai-moderation-audit.schema';
import {
  AiContextCorpus,
  AiContextCorpusSchema,
  AiTrainingBatch,
  AiTrainingBatchSchema,
  GrammarEmbedding,
  GrammarEmbeddingSchema,
  QdrantCollection,
  QdrantCollectionSchema,
  QdrantSyncStatus,
  QdrantSyncStatusSchema,
  ToeicEmbedding,
  ToeicEmbeddingSchema,
  VocabularyEmbedding,
  VocabularyEmbeddingSchema,
} from '@apps/ai-service/src/schemas/ai-rag-embedding.schema';

import { AiServiceController } from '@apps/ai-service/src/ai-service.controller';
import { AiServiceService } from '@apps/ai-service/src/ai-service.service';
import { AiEngineService } from '@apps/ai-service/src/services/ai-engine.service';
import { AiQuotaService } from '@apps/ai-service/src/services/ai-quota.service';
import { AiCacheService } from '@apps/ai-service/src/services/ai-cache.service';
import { AiEvaluationService } from '@apps/ai-service/src/services/ai-evaluation.service';
import { AiRecommendationService } from '@apps/ai-service/src/services/ai-recommendation.service';
import { AiTranslationService } from '@apps/ai-service/src/services/ai-translation.service';
import { AiChatService } from '@apps/ai-service/src/services/ai-chat.service';
import { AiLearningProfileService } from '@apps/ai-service/src/services/ai-learning-profile.service';
import { VocabularyGenerationService } from '@apps/ai-service/src/services/vocabulary-generation.service';
import { VocabularyGenerationConsumer } from '@apps/ai-service/src/services/vocabulary-generation.consumer';

@Module({
  imports: [
    BetterStackModule,
    ScheduleModule.forRoot(),
    ConfigModule.forRoot({
      ...configOptions,
      load: [AI_SERVICE_CONFIG],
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
      { name: AiSetting.name, schema: AiSettingSchema },
      { name: AiModel.name, schema: AiModelSchema },
      { name: AiPrompt.name, schema: AiPromptSchema },
      { name: AiEvaluationResult.name, schema: AiEvaluationResultSchema },
      { name: AiResponseFeedback.name, schema: AiResponseFeedbackSchema },
      { name: AiRecommendation.name, schema: AiRecommendationSchema },
      { name: AiTranslationSession.name, schema: AiTranslationSessionSchema },
      { name: AiTranslationMemory.name, schema: AiTranslationMemorySchema },
      { name: AiChatSession.name, schema: AiChatSessionSchema },
      { name: AiChatMessage.name, schema: AiChatMessageSchema },
      { name: UserLearningProfile.name, schema: UserLearningProfileSchema },
      { name: UserConversationContext.name, schema: UserConversationContextSchema },
      { name: AiCache.name, schema: AiCacheSchema },
      { name: AiUsageLog.name, schema: AiUsageLogSchema },
      { name: AiUsageSummary.name, schema: AiUsageSummarySchema },
      { name: AiUserQuota.name, schema: AiUserQuotaSchema },
      { name: AiPremiumAccessLog.name, schema: AiPremiumAccessLogSchema },
      { name: AiQuotaAlert.name, schema: AiQuotaAlertSchema },
      { name: UserAiInteraction.name, schema: UserAiInteractionSchema },
      { name: AiContentFlag.name, schema: AiContentFlagSchema },
      { name: AiError.name, schema: AiErrorSchema },
      { name: AdminAiAudit.name, schema: AdminAiAuditSchema },
      { name: QdrantCollection.name, schema: QdrantCollectionSchema },
      { name: QdrantSyncStatus.name, schema: QdrantSyncStatusSchema },
      { name: VocabularyEmbedding.name, schema: VocabularyEmbeddingSchema },
      { name: GrammarEmbedding.name, schema: GrammarEmbeddingSchema },
      { name: ToeicEmbedding.name, schema: ToeicEmbeddingSchema },
      { name: AiContextCorpus.name, schema: AiContextCorpusSchema },
      { name: AiTrainingBatch.name, schema: AiTrainingBatchSchema },
    ]),
    RedisModule,
    RabbitMQModule,
    IdempotencyModule,
  ],
  controllers: [AiServiceController],
  providers: [
    AiServiceService,
    AiEngineService,
    AiQuotaService,
    AiQuotaConsumer,
    AiCacheService,
    AiEvaluationService,
    AiRecommendationService,
    AiTranslationService,
    AiChatService,
    AiLearningProfileService,
    VocabularyGenerationService,
    VocabularyGenerationConsumer,
    {
      provide: APP_GUARD,
      useClass: InternalSecretGuard,
    },
    {
      provide: DiscoveryClientService,
      useFactory: (configService: ConfigService) => new DiscoveryClientService(configService, 'ai'),
      inject: [ConfigService],
    },
  ],
  exports: [
    AiServiceService,
    AiEngineService,
    AiQuotaService,
    AiQuotaConsumer,
    AiEvaluationService,
    AiRecommendationService,
    VocabularyGenerationService,
  ],
})
export class AiServiceModule {}
