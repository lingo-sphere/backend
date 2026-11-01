// Module chính của practice-service kết nối cơ sở dữ liệu, message bus và các feature module.

import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { configOptions } from '@libs/config/configuration';
import { PRACTICE_SERVICE_CONFIG } from '@libs/config/ports.config';
import { InternalSecretGuard, RedisModule, RabbitMQModule, BetterStackModule } from '@libs/common/src';
import { DiscoveryClientService } from '@libs/config/src';

import { PracticeServiceController } from './practice-service.controller';
import { PracticeServiceService } from './practice-service.service';

// ============================================================================
// FEATURE MODULES
// ============================================================================
import { PronunciationModule } from './modules/pronunciation/pronunciation.module';
import { TaxonomyModule } from './modules/taxonomy/taxonomy.module';
import { MistakesModule } from './modules/mistakes/mistakes.module';
import { SrsModule } from './modules/srs/srs.module';
import { CoreModule } from './modules/core/core.module';
import { RemedialModule } from './modules/remedial/remedial.module';

@Module({
  imports: [
    BetterStackModule,
    ConfigModule.forRoot({
      ...configOptions,
      load: [PRACTICE_SERVICE_CONFIG],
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
    RedisModule,
    RabbitMQModule,

    // Feature Modules
    PronunciationModule,
    TaxonomyModule,
    MistakesModule,
    SrsModule,
    CoreModule,
    RemedialModule,
  ],
  controllers: [PracticeServiceController],
  providers: [
    PracticeServiceService,
    {
      provide: APP_GUARD,
      useClass: InternalSecretGuard,
    },
    {
      provide: DiscoveryClientService,
      useFactory: (configService: ConfigService) => new DiscoveryClientService(configService, 'practice'),
      inject: [ConfigService],
    },
  ],
  exports: [
    PracticeServiceService,
    PronunciationModule,
    TaxonomyModule,
    MistakesModule,
    SrsModule,
    CoreModule,
    RemedialModule,
  ],
})
export class PracticeServiceModule { }
