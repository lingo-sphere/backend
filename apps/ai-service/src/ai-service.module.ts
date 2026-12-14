import { MediaReferenceModule } from '@libs/common/src/media-reference.module';
import { AiPerformance, AiPerformanceSchema } from './schemas/ai-performance.schema';
import { AiPerformanceService } from './services/ai-performance.service';
import { AiPerformanceInterceptor } from './services/ai-performance.interceptor';
import { AiProviderLimiterService } from './services/ai-provider-limiter.service';
import { WritingImageService } from './services/writing-image.service';
import { WritingGrammarCheckerService } from './services/writing-grammar-checker.service';
import { CalibrationAnchor, CalibrationAnchorSchema } from './schemas/calibration-anchor.schema';
import { CalibrationAnchorService } from './services/calibration-anchor.service';
import { CalibrationAnchorConsumer } from './services/calibration-anchor.consumer';
import { AiWritingRequest, AiWritingRequestSchema } from './schemas/ai-writing-request.schema';
// Module cấu hình các thành phần controllers, providers và consumers cho dịch vụ ai-service.

import { Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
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
import { AiUsageLog, AiUsageLogSchema } from '@apps/ai-service/src/schemas/ai-usage.schema';
import {
  AiPremiumAccessLog,
  AiPremiumAccessLogSchema,
  AiQuotaAlert,
  AiQuotaAlertSchema,
  AiUserQuota,
  AiUserQuotaSchema,
} from '@apps/ai-service/src/schemas/ai-user-quota.schema';

import { AiServiceController } from '@apps/ai-service/src/ai-service.controller';
import { AiServiceService } from '@apps/ai-service/src/ai-service.service';
import { AiEngineService } from '@apps/ai-service/src/services/ai-engine.service';
import { AiQuotaService } from '@apps/ai-service/src/services/ai-quota.service';
import { AiCacheService } from '@apps/ai-service/src/services/ai-cache.service';
import { AiEvaluationService } from '@apps/ai-service/src/services/ai-evaluation.service';
import { AiTranslationService } from '@apps/ai-service/src/services/ai-translation.service';
import { AiChatService } from '@apps/ai-service/src/services/ai-chat.service';
import { AiLearningProfileService } from '@apps/ai-service/src/services/ai-learning-profile.service';
import { VocabularyGenerationService } from '@apps/ai-service/src/services/vocabulary-generation.service';
import { AiAuditService } from './services/ai-audit.service';
import { AzureSpeechUsage, AzureSpeechUsageSchema } from './schemas/azure-speech-usage.schema';
import { AzureSpeechUsageService } from './services/azure-speech-usage.service';
import { PracticeAnalysisQuotaService } from './services/practice-analysis-quota.service';
import { AzureSpeechService } from './services/azure-speech.service';
import { AzureSpeakingGraderService } from './services/azure-speaking-grader.service';
import { VocabularyGenerationConsumer } from '@apps/ai-service/src/services/vocabulary-generation.consumer';

@Module({
  imports: [
    MediaReferenceModule.register('AI'),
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
      { name: AiPerformance.name, schema: AiPerformanceSchema },
      { name: AzureSpeechUsage.name, schema: AzureSpeechUsageSchema },
      { name: AiSetting.name, schema: AiSettingSchema },
      { name: AiModel.name, schema: AiModelSchema },
      { name: AiPrompt.name, schema: AiPromptSchema },
      { name: AiEvaluationResult.name, schema: AiEvaluationResultSchema },
      { name: AiWritingRequest.name, schema: AiWritingRequestSchema },
      { name: AiResponseFeedback.name, schema: AiResponseFeedbackSchema },
      { name: AiTranslationSession.name, schema: AiTranslationSessionSchema },
      { name: AiTranslationMemory.name, schema: AiTranslationMemorySchema },
      { name: AiChatSession.name, schema: AiChatSessionSchema },
      { name: AiChatMessage.name, schema: AiChatMessageSchema },
      { name: UserLearningProfile.name, schema: UserLearningProfileSchema },
      { name: UserConversationContext.name, schema: UserConversationContextSchema },
      { name: AiCache.name, schema: AiCacheSchema },
      { name: AiUsageLog.name, schema: AiUsageLogSchema },
      { name: AiUserQuota.name, schema: AiUserQuotaSchema },
      { name: AiPremiumAccessLog.name, schema: AiPremiumAccessLogSchema },
      { name: AiQuotaAlert.name, schema: AiQuotaAlertSchema },
      { name: CalibrationAnchor.name, schema: CalibrationAnchorSchema },
    ]),
    RedisModule,
    RabbitMQModule,
    IdempotencyModule,
  ],
  controllers: [AiServiceController],
  providers: [
    AiPerformanceService,
    { provide: APP_INTERCEPTOR, useClass: AiPerformanceInterceptor },
    WritingImageService,
    WritingGrammarCheckerService,
    CalibrationAnchorService,
    CalibrationAnchorConsumer,
    PracticeAnalysisQuotaService,
    AiProviderLimiterService,
    AzureSpeechService,
    AzureSpeakingGraderService,
    AzureSpeechUsageService,
    AiAuditService,
    AiServiceService,
    AiEngineService,
    AiQuotaService,
    AiQuotaConsumer,
    AiCacheService,
    AiEvaluationService,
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
    VocabularyGenerationService,
  ],
})
export class AiServiceModule {}
