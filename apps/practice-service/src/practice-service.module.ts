import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { PracticeServiceController } from '@apps/practice-service/src/practice-service.controller';
import { PracticeServiceService } from '@apps/practice-service/src/practice-service.service';
import { configOptions } from '@libs/config/configuration';
import { PRACTICE_SERVICE_CONFIG } from '@libs/config/ports.config';
import { DiscoveryClientService } from '@libs/config/src';

import { PracticeSession, PracticeSessionSchema } from '@apps/practice-service/src/schemas/practice-session.schema';
import { PracticeSet, PracticeSetSchema } from '@apps/practice-service/src/schemas/practice-set.schema';
import { FlashcardDeck, FlashcardDeckSchema } from '@apps/practice-service/src/schemas/flashcard-deck.schema';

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
    MongooseModule.forFeature([
      { name: PracticeSession.name, schema: PracticeSessionSchema },
      { name: PracticeSet.name, schema: PracticeSetSchema },
      { name: FlashcardDeck.name, schema: FlashcardDeckSchema },
    ]),
  ],
  controllers: [PracticeServiceController],
  providers: [
    PracticeServiceService,
    ConfigService,
    {
      provide: DiscoveryClientService,
      useFactory: (configService: ConfigService) => new DiscoveryClientService(configService, 'practice'),
      inject: [ConfigService],
    },
  ],
  exports: [PracticeServiceService],
})
export class PracticeServiceModule {}
