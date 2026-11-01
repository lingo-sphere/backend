// Module cấu hình các thành phần controllers, providers và chiến lược xác thực cho auth-service.

import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { APP_GUARD } from '@nestjs/core';
import { AuthServiceController } from '@apps/auth-service/src/auth-service.controller';
import { AuthServiceService } from '@apps/auth-service/src/auth-service.service';
import { RbacService } from '@apps/auth-service/src/services/rbac.service';
import { GoogleAuthService } from '@apps/auth-service/src/services/google-auth.service';
import { TokenService } from '@apps/auth-service/src/services/token.service';
import { OtpService } from '@apps/auth-service/src/services/otp.service';
import { PasswordService } from '@apps/auth-service/src/services/password.service';
import { AuditService } from '@apps/auth-service/src/services/audit.service';
import { configOptions } from '@libs/config/configuration';
import { AUTH_SERVICE_CONFIG } from '@libs/config/ports.config';
import { DiscoveryClientService } from '@libs/config/src';
import { BetterStackModule, InternalSecretGuard, JwtAuthGuard, JwtStrategy, LocalAuthGuard, RabbitMQModule, OutboxModule, RedisModule } from '@libs/common/src';
import { LocalStrategy } from '@apps/auth-service/src/strategies/local.strategy';

import { AuthAccount, AuthAccountSchema } from '@apps/auth-service/src/schemas/auth-account.schema';
import { AuthRefreshToken, AuthRefreshTokenSchema } from '@apps/auth-service/src/schemas/auth-refresh-token.schema';
import { AuthAuditLog, AuthAuditLogSchema } from '@apps/auth-service/src/schemas/auth-audit-log.schema';
import { Role, RoleSchema } from '@apps/auth-service/src/schemas/role.schema';
import { Permission, PermissionSchema } from '@apps/auth-service/src/schemas/permission.schema';

@Module({
  imports: [
    BetterStackModule,
    ConfigModule.forRoot({
      ...configOptions,
      load: [AUTH_SERVICE_CONFIG],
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
      { name: AuthAccount.name, schema: AuthAccountSchema },
      { name: AuthRefreshToken.name, schema: AuthRefreshTokenSchema },
      { name: AuthAuditLog.name, schema: AuthAuditLogSchema },
      { name: Role.name, schema: RoleSchema },
      { name: Permission.name, schema: PermissionSchema },
    ]),
    PassportModule,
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
    RabbitMQModule,
    OutboxModule,
    RedisModule,
  ],
  controllers: [AuthServiceController],
  providers: [
    AuthServiceService,
    GoogleAuthService,
    RbacService,
    TokenService,
    OtpService,
    PasswordService,
    AuditService,
    LocalStrategy,
    JwtStrategy,
    LocalAuthGuard,
    {
      provide: APP_GUARD,
      useClass: InternalSecretGuard,
    },
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: DiscoveryClientService,
      useFactory: (configService: ConfigService) => new DiscoveryClientService(configService, 'auth'),
      inject: [ConfigService],
    },
  ],
  exports: [
    AuthServiceService,
    GoogleAuthService,
    RbacService,
    TokenService,
    OtpService,
    PasswordService,
    AuditService,
  ],
})
export class AuthServiceModule {}
