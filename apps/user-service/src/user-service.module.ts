import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { UserServiceController } from '@apps/user-service/src/user-service.controller';
import { UserServiceService } from '@apps/user-service/src/user-service.service';
import { configOptions } from '@libs/config/configuration';
import { USER_SERVICE_CONFIG } from '@libs/config/ports.config';

import { MongooseModule } from '@nestjs/mongoose';
import { DiscoveryClientService } from '@libs/config/src';

@Module({
    imports: [
        ConfigModule.forRoot({
            ...configOptions,
            load: [USER_SERVICE_CONFIG],
        }),
        MongooseModule.forRootAsync({
            imports: [ConfigModule],
            useFactory: (configService: ConfigService) => ({
                uri: configService.get<string>('user.mongo.uri'),
            }),
            inject: [ConfigService],
        }),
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
})
export class UserServiceModule { }
