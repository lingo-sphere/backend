// Module cấu hình các thành phần controllers, schemas và domain services cho media-service.

import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { ScheduleModule } from '@nestjs/schedule';
import { MediaServiceController } from '@apps/media-service/src/media-service.controller';
import { MediaServiceService } from '@apps/media-service/src/media-service.service';
import { MediaStorageService } from '@apps/media-service/src/services/media-storage.service';
import { MediaQuotaService } from '@apps/media-service/src/services/media-quota.service';
import { MediaPronunciationService } from '@apps/media-service/src/services/media-pronunciation.service';
import { MediaCollectionService } from '@apps/media-service/src/services/media-collection.service';
import { configOptions } from '@libs/config/configuration';
import { MEDIA_SERVICE_CONFIG } from '@libs/config/ports.config';
import { DiscoveryClientService } from '@libs/config/src';
import { InternalSecretGuard, RedisModule, RabbitMQModule, BetterStackModule } from '@libs/common/src';
import { VocabularyAudioService } from '@apps/media-service/src/services/vocabulary-audio.service';
import { VocabularyAudioConsumer } from '@apps/media-service/src/services/vocabulary-audio.consumer';
import { PracticeAudioService } from '@apps/media-service/src/services/practice-audio.service';

import { MediaFile, MediaFileSchema } from '@apps/media-service/src/schemas/media-file.schema';
import { MediaCollection, MediaCollectionSchema } from '@apps/media-service/src/schemas/media-collection.schema';
import { MediaCollectionFile, MediaCollectionFileSchema } from '@apps/media-service/src/schemas/media-collection-file.schema';
import { AudioPronunciation, AudioPronunciationSchema } from '@apps/media-service/src/schemas/audio-pronunciation.schema';
import { AudioGeneration, AudioGenerationSchema } from '@apps/media-service/src/schemas/audio-generation.schema';
import { MediaUploadLog, MediaUploadLogSchema } from '@apps/media-service/src/schemas/media-upload-log.schema';
import { MediaUsageLog, MediaUsageLogSchema } from '@apps/media-service/src/schemas/media-usage-log.schema';
import { StorageQuota, StorageQuotaSchema } from '@apps/media-service/src/schemas/storage-quota.schema';
import { StorageStatistic, StorageStatisticSchema } from '@apps/media-service/src/schemas/storage-statistic.schema';
import { StorageAlert, StorageAlertSchema } from '@apps/media-service/src/schemas/storage-alert.schema';
import { MediaAudit, MediaAuditSchema } from '@apps/media-service/src/schemas/media-audit.schema';
import { CdnCacheStatus, CdnCacheStatusSchema } from '@apps/media-service/src/schemas/cdn-cache-status.schema';
import { MediaRetentionSchedule, MediaRetentionScheduleSchema } from '@apps/media-service/src/schemas/media-retention-schedule.schema';

@Module({
  imports: [
    BetterStackModule,
    ConfigModule.forRoot({
      ...configOptions,
      load: [MEDIA_SERVICE_CONFIG],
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
      { name: MediaFile.name, schema: MediaFileSchema },
      { name: MediaCollection.name, schema: MediaCollectionSchema },
      { name: MediaCollectionFile.name, schema: MediaCollectionFileSchema },
      { name: AudioPronunciation.name, schema: AudioPronunciationSchema },
      { name: AudioGeneration.name, schema: AudioGenerationSchema },
      { name: MediaUploadLog.name, schema: MediaUploadLogSchema },
      { name: MediaUsageLog.name, schema: MediaUsageLogSchema },
      { name: StorageQuota.name, schema: StorageQuotaSchema },
      { name: StorageStatistic.name, schema: StorageStatisticSchema },
      { name: StorageAlert.name, schema: StorageAlertSchema },
      { name: MediaAudit.name, schema: MediaAuditSchema },
      { name: CdnCacheStatus.name, schema: CdnCacheStatusSchema },
      { name: MediaRetentionSchedule.name, schema: MediaRetentionScheduleSchema },
    ]),
    ScheduleModule.forRoot(),
    RedisModule,
    RabbitMQModule,
  ],
  controllers: [MediaServiceController],
  providers: [
    MediaServiceService,
    MediaStorageService,
    MediaQuotaService,
    MediaPronunciationService,
    MediaCollectionService,
    VocabularyAudioService,
    VocabularyAudioConsumer,
    PracticeAudioService,
    {
      provide: APP_GUARD,
      useClass: InternalSecretGuard,
    },
    {
      provide: DiscoveryClientService,
      useFactory: (configService: ConfigService) => new DiscoveryClientService(configService, 'media'),
      inject: [ConfigService],
    },
  ],
  exports: [
    MediaServiceService,
    MediaStorageService,
    MediaQuotaService,
    MediaPronunciationService,
    MediaCollectionService,
    VocabularyAudioService,
    PracticeAudioService,
    {
      provide: APP_GUARD,
      useClass: InternalSecretGuard,
    },
  ],
})
export class MediaServiceModule {}
