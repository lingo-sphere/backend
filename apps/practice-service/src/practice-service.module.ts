// Module chính của practice-service kết nối cơ sở dữ liệu, message bus và các feature module.

import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { configOptions } from '@libs/config/configuration';
import { PRACTICE_SERVICE_CONFIG } from '@libs/config/ports.config';
import { RedisModule, RabbitMQModule } from '@libs/common/src';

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

@Module({
  imports: [
    ConfigModule.forRoot({
      ...configOptions,
      load: [PRACTICE_SERVICE_CONFIG],
    }),
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        uri: configService.getOrThrow<string>('mongo.uri'),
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
  ],
  controllers: [PracticeServiceController],
  providers: [
    PracticeServiceService,
  ],
  exports: [
    PracticeServiceService,
    PronunciationModule,
    TaxonomyModule,
    MistakesModule,
    SrsModule,
    CoreModule,
  ],
})
export class PracticeServiceModule { }
