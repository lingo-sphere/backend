// Module cấu hình các thành phần controllers, providers, guards và middleware cho api-gateway.

import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { PracticeReviewGatewayController } from '@apps/api-gateway/src/controllers/practice-review-gateway.controller';
import { GrammarTheoryGatewayController } from '@apps/api-gateway/src/controllers/grammar-theory-gateway.controller';
import { SpeakingGrammarGatewayController, WritingGrammarGatewayController } from '@apps/api-gateway/src/controllers/speaking-grammar-gateway.controller';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { HttpModule } from '@nestjs/axios';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { APP_GUARD, DiscoveryModule } from '@nestjs/core';

import { GatewayRootController } from '@apps/api-gateway/src/controllers/gateway-root.controller';
import { AuthGatewayController } from '@apps/api-gateway/src/controllers/auth-gateway.controller';
import { UserGatewayController } from '@apps/api-gateway/src/controllers/user-gateway.controller';
import { CourseGatewayController } from '@apps/api-gateway/src/controllers/course-gateway.controller';
import { ExamGatewayController } from '@apps/api-gateway/src/controllers/exam-gateway.controller';
import { MediaGatewayController } from '@apps/api-gateway/src/controllers/media-gateway.controller';
import { ProgressGatewayController } from '@apps/api-gateway/src/controllers/progress-gateway.controller';
import { NotificationGatewayController } from '@apps/api-gateway/src/controllers/notification-gateway.controller';
import { AiGatewayController } from '@apps/api-gateway/src/controllers/ai-gateway.controller';
import { PracticeGatewayController } from '@apps/api-gateway/src/controllers/practice-gateway.controller';
import { VocabularyGatewayController } from '@apps/api-gateway/src/controllers/vocabulary-gateway.controller';
import { CommunityGatewayController } from '@apps/api-gateway/src/controllers/community-gateway.controller';
import { RoleGatewayController } from '@apps/api-gateway/src/controllers/role-gateway.controller';
import { PermissionGatewayController } from '@apps/api-gateway/src/controllers/permission-gateway.controller';

import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import { CourseAuthorEnrichmentService } from '@apps/api-gateway/src/services/course-author-enrichment.service';
import { DatabaseSeederService } from '@apps/api-gateway/src/services/database-seeder.service';
import { GatewayRouteRegistryService } from '@apps/api-gateway/src/services/gateway-route-registry.service';
import { configOptions } from '@libs/config/configuration';
import { API_GATEWAY_CONFIG } from '@libs/config/ports.config';
import { DiscoveryClientService } from '@libs/config/src';
import { SessionStreamService } from '@apps/api-gateway/src/services/session-stream.service';
import {
  BetterStackModule,
  CorrelationIdMiddleware,
  JwtAuthGuard,
  JwtStrategy,
  RabbitMQModule,
  RateLimitGuard,
  RedisModule,
  RolesGuard,
} from '@libs/common/src';

@Module({
  imports: [
    ConfigModule.forRoot({
      ...configOptions,
      load: [API_GATEWAY_CONFIG],
    }),
    HttpModule.register({
      timeout: 120000,
      maxRedirects: 5,
    }),
    PassportModule,
    DiscoveryModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        secret: configService.getOrThrow<string>('jwt.accessSecret'),
        signOptions: {
          expiresIn: configService.getOrThrow<string>('jwt.accessExpiresIn'),
        },
      }),
      inject: [ConfigService],
    }),
    RedisModule,
    RabbitMQModule,
    BetterStackModule,
  ],
  controllers: [PracticeReviewGatewayController, GrammarTheoryGatewayController, SpeakingGrammarGatewayController, WritingGrammarGatewayController,
    GatewayRootController,
    AuthGatewayController,
    UserGatewayController,
    CourseGatewayController,
    ExamGatewayController,
    MediaGatewayController,
    ProgressGatewayController,
    NotificationGatewayController,
    AiGatewayController,
    PracticeGatewayController,
    VocabularyGatewayController,
    CommunityGatewayController,
    RoleGatewayController,
    PermissionGatewayController,
  ],
  providers: [
    ApiGatewayService,
    CourseAuthorEnrichmentService,
    SessionStreamService,
    GatewayRouteRegistryService,
    DatabaseSeederService,
    JwtStrategy,
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RateLimitGuard,
    },
    {
      provide: DiscoveryClientService,
      useFactory: (configService: ConfigService) => new DiscoveryClientService(configService, 'gateway'),
      inject: [ConfigService],
    },
  ],
})
export class ApiGatewayModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(CorrelationIdMiddleware).forRoutes('*');
  }
}
