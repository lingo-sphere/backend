import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { UserServiceController } from '@apps/user-service/src/user-service.controller';
import { UserServiceService } from '@apps/user-service/src/user-service.service';
import { configOptions } from '@libs/config/configuration';
import { USER_SERVICE_CONFIG } from '@libs/config/ports.config';

@Module({
    imports: [
        ConfigModule.forRoot({
            ...configOptions,
            load: [USER_SERVICE_CONFIG],
        }),
    ],
    controllers: [UserServiceController],
    providers: [UserServiceService, ConfigService],
})
export class UserServiceModule { }
