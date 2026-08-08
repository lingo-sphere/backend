import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ApiGatewayController } from '@apps/api-gateway/src/api-gateway.controller';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import { configOptions } from '@libs/config/configuration';
import { API_GATEWAY_CONFIG } from '@libs/config/ports.config';

@Module({
    imports: [
        ConfigModule.forRoot({
            ...configOptions,
            load: [API_GATEWAY_CONFIG],
        }),
    ],
    controllers: [ApiGatewayController],
    providers: [ApiGatewayService, ConfigService],
})
export class ApiGatewayModule { }
