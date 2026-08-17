import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { AiServiceController } from '@apps/ai-service/src/ai-service.controller';
import { AiServiceService } from '@apps/ai-service/src/ai-service.service';
import { configOptions } from '@libs/config/configuration';
import { AI_SERVICE_CONFIG } from '@libs/config/ports.config';
import { DiscoveryClientService } from '@libs/config/src';

import { AiModel, AiModelSchema } from '@apps/ai-service/src/schemas/ai-model.schema';
import { AiPrompt, AiPromptSchema } from '@apps/ai-service/src/schemas/ai-prompt.schema';
import { AiChatConversation, AiChatConversationSchema } from '@apps/ai-service/src/schemas/ai-chat-conversation.schema';

@Module({
  imports: [
    ConfigModule.forRoot({
      ...configOptions,
      load: [AI_SERVICE_CONFIG],
    }),
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        uri: configService.getOrThrow<string>('mongo.uri'),
      }),
      inject: [ConfigService],
    }),
    MongooseModule.forFeature([
      { name: AiModel.name, schema: AiModelSchema },
      { name: AiPrompt.name, schema: AiPromptSchema },
      { name: AiChatConversation.name, schema: AiChatConversationSchema },
    ]),
  ],
  controllers: [AiServiceController],
  providers: [
    AiServiceService,
    ConfigService,
    {
      provide: DiscoveryClientService,
      useFactory: (configService: ConfigService) => new DiscoveryClientService(configService, 'ai'),
      inject: [ConfigService],
    },
  ],
  exports: [AiServiceService],
})
export class AiServiceModule {}
