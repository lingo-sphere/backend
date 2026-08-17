import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { UserServiceController } from '@apps/user-service/src/user-service.controller';
import { UserServiceService } from '@apps/user-service/src/user-service.service';
import { configOptions } from '@libs/config/configuration';
import { USER_SERVICE_CONFIG } from '@libs/config/ports.config';
import { DiscoveryClientService } from '@libs/config/src';
import { RabbitMQModule } from '@libs/common/src';

import { UserProfile, UserProfileSchema } from '@apps/user-service/src/schemas/user-profile.schema';
import { UserGamification, UserGamificationSchema } from '@apps/user-service/src/schemas/user-gamification.schema';
import { UserSetting, UserSettingSchema } from '@apps/user-service/src/schemas/user-setting.schema';

@Module({
  imports: [
    ConfigModule.forRoot({
      ...configOptions,
      load: [USER_SERVICE_CONFIG],
    }),
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        uri: configService.getOrThrow<string>('mongo.uri'),
      }),
      inject: [ConfigService],
    }),
    MongooseModule.forFeature([
      { name: UserProfile.name, schema: UserProfileSchema },
      { name: UserGamification.name, schema: UserGamificationSchema },
      { name: UserSetting.name, schema: UserSettingSchema },
    ]),
    RabbitMQModule,
  ],
  controllers: [UserServiceController],
  providers: [
    UserServiceService,
    ConfigService,
    {
      provide: DiscoveryClientService,
      useFactory: (configService: ConfigService) => new DiscoveryClientService(configService, 'user'),
      inject: [ConfigService],
    },
  ],
  exports: [UserServiceService],
})
export class UserServiceModule {}
