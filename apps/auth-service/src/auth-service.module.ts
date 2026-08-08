import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthServiceController } from '@apps/auth-service/src/auth-service.controller';
import { AuthServiceService } from '@apps/auth-service/src/auth-service.service';
import { configOptions } from '@libs/config/configuration';
import { AUTH_SERVICE_CONFIG } from '@libs/config/ports.config';

@Module({
    imports: [
        ConfigModule.forRoot({
            ...configOptions,
            load: [AUTH_SERVICE_CONFIG],
        }),
    ],
    controllers: [AuthServiceController],
    providers: [AuthServiceService, ConfigService],
})
export class AuthServiceModule { }
