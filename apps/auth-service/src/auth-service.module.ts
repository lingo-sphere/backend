import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthServiceController } from '@apps/auth-service/src/auth-service.controller';
import { AuthServiceService } from '@apps/auth-service/src/auth-service.service';
import { configOptions } from '@libs/config/configuration';
import { AUTH_SERVICE_CONFIG } from '@libs/config/ports.config';

import { MongooseModule } from '@nestjs/mongoose';
import { DiscoveryClientService } from '@libs/config/src';

@Module({
    imports: [
        ConfigModule.forRoot({
            ...configOptions,
            load: [AUTH_SERVICE_CONFIG],
        }),
        MongooseModule.forRootAsync({
            imports: [ConfigModule],
            useFactory: (configService: ConfigService) => ({
                uri: configService.get<string>('auth.mongo.uri'),
            }),
            inject: [ConfigService],
        }),
    ],
    controllers: [AuthServiceController],
    providers: [
        AuthServiceService,
        ConfigService,
        {
            provide: DiscoveryClientService,
            useFactory: (configService: ConfigService) => new DiscoveryClientService(configService, 'auth'),
            inject: [ConfigService],
        },
    ],
})
export class AuthServiceModule { }
