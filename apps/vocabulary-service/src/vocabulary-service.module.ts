import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { VocabularyServiceController } from '@apps/vocabulary-service/src/vocabulary-service.controller';
import { VocabularyServiceService } from '@apps/vocabulary-service/src/vocabulary-service.service';
import { configOptions } from '@libs/config/configuration';
import { VOCABULARY_SERVICE_CONFIG } from '@libs/config/ports.config';

@Module({
    imports: [
        ConfigModule.forRoot({
            ...configOptions,
            load: [VOCABULARY_SERVICE_CONFIG],
        }),
    ],
    controllers: [VocabularyServiceController],
    providers: [VocabularyServiceService, ConfigService],
})
export class VocabularyServiceModule { }
