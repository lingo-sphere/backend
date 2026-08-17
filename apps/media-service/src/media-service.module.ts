import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { MediaServiceController } from '@apps/media-service/src/media-service.controller';
import { MediaServiceService } from '@apps/media-service/src/media-service.service';
import { configOptions } from '@libs/config/configuration';
import { MEDIA_SERVICE_CONFIG } from '@libs/config/ports.config';
import { DiscoveryClientService } from '@libs/config/src';

import { MediaFile, MediaFileSchema } from '@apps/media-service/src/schemas/media-file.schema';
import { MediaCollection, MediaCollectionSchema } from '@apps/media-service/src/schemas/media-collection.schema';

@Module({
  imports: [
    ConfigModule.forRoot({
      ...configOptions,
      load: [MEDIA_SERVICE_CONFIG],
    }),
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        uri: configService.getOrThrow<string>('mongo.uri'),
      }),
      inject: [ConfigService],
    }),
    MongooseModule.forFeature([
      { name: MediaFile.name, schema: MediaFileSchema },
      { name: MediaCollection.name, schema: MediaCollectionSchema },
    ]),
  ],
  controllers: [MediaServiceController],
  providers: [
    MediaServiceService,
    ConfigService,
    {
      provide: DiscoveryClientService,
      useFactory: (configService: ConfigService) => new DiscoveryClientService(configService, 'media'),
      inject: [ConfigService],
    },
  ],
  exports: [MediaServiceService],
})
export class MediaServiceModule {}
