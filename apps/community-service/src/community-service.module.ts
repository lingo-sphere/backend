import { MediaReferenceModule } from '@libs/common/src/media-reference.module';
// Module cấu hình các thành phần schemas, services, websocket gateway cho community-service.
import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { JwtModule } from '@nestjs/jwt';
import { CommunityServiceController } from '@apps/community-service/src/community-service.controller';
import { ChatRoom, ChatRoomSchema } from '@apps/community-service/src/schemas/chat-room.schema';
import { ChatMessage, ChatMessageSchema } from '@apps/community-service/src/schemas/chat-message.schema';
import { CommunityMember, CommunityMemberSchema } from '@apps/community-service/src/schemas/community-member.schema';
import { ChatRoomService } from '@apps/community-service/src/services/chat-room.service';
import { ChatMessageService } from '@apps/community-service/src/services/chat-message.service';
import { CommunityMemberService } from '@apps/community-service/src/services/community-member.service';
import { CommunityChatGateway } from '@apps/community-service/src/gateways/community-chat.gateway';
import { configOptions } from '@libs/config/configuration';
import { COMMUNITY_SERVICE_CONFIG } from '@libs/config/ports.config';
import { DiscoveryClientService } from '@libs/config/src';
import { InternalSecretGuard, RedisModule, BetterStackModule } from '@libs/common/src';

@Module({
  imports: [
    MediaReferenceModule.register('COMMUNITY'),
    BetterStackModule,
    ConfigModule.forRoot({
      ...configOptions,
      load: [COMMUNITY_SERVICE_CONFIG],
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
      { name: ChatRoom.name, schema: ChatRoomSchema },
      { name: ChatMessage.name, schema: ChatMessageSchema },
      { name: CommunityMember.name, schema: CommunityMemberSchema },
    ]),
    RedisModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        secret: configService.getOrThrow<string>('jwt.accessSecret'),
      }),
      inject: [ConfigService],
    }),
  ],
  controllers: [CommunityServiceController],
  providers: [
    ChatRoomService,
    ChatMessageService,
    CommunityMemberService,
    CommunityChatGateway,
    {
      provide: APP_GUARD,
      useClass: InternalSecretGuard,
    },
    {
      provide: DiscoveryClientService,
      useFactory: (configService: ConfigService) => new DiscoveryClientService(configService, 'community'),
      inject: [ConfigService],
    },
  ],
  exports: [ChatRoomService, ChatMessageService, CommunityMemberService],
})
export class CommunityServiceModule {}
