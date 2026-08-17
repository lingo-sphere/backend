import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { VocabularyServiceController } from '@apps/vocabulary-service/src/vocabulary-service.controller';
import { VocabularyServiceService } from '@apps/vocabulary-service/src/vocabulary-service.service';
import { configOptions } from '@libs/config/configuration';
import { VOCABULARY_SERVICE_CONFIG } from '@libs/config/ports.config';
import { DiscoveryClientService } from '@libs/config/src';

import { LexicalItem, LexicalItemSchema } from '@apps/vocabulary-service/src/schemas/lexical-item.schema';
import { Meaning, MeaningSchema } from '@apps/vocabulary-service/src/schemas/meaning.schema';
import { Topic, TopicSchema } from '@apps/vocabulary-service/src/schemas/topic.schema';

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
      { name: Topic.name, schema: TopicSchema },
    ]),
  ],
  controllers: [VocabularyServiceController],
  providers: [
    VocabularyServiceService,
    ConfigService,
    {
      provide: DiscoveryClientService,
      useFactory: (configService: ConfigService) => new DiscoveryClientService(configService, 'vocabulary'),
      inject: [ConfigService],
    },
  ],
  exports: [VocabularyServiceService],
})
export class VocabularyServiceModule {}
