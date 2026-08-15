import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ApiGatewayController } from '@apps/api-gateway/src/api-gateway.controller';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import { configOptions } from '@libs/config/configuration';
import { API_GATEWAY_CONFIG } from '@libs/config/ports.config';

import { DiscoveryClientService } from '@libs/config/src';

@Module({
    imports: [
        ConfigModule.forRoot({
            ...configOptions,
            load: [API_GATEWAY_CONFIG],
        }),
    ],
    controllers: [ApiGatewayController],
    providers: [
        ApiGatewayService,
        ConfigService,
        {
            provide: DiscoveryClientService,
            useFactory: (configService: ConfigService) => new DiscoveryClientService(configService, 'gateway'),
            inject: [ConfigService],
        },
    ],
})
export class ApiGatewayModule { }
