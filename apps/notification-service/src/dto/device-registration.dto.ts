import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { DevicePlatform } from '@apps/notification-service/src/schemas/device-registration.schema';

export class RegisterDeviceDto {
  @IsNotEmpty({ message: 'device_id không được để trống' })
  @IsString()
  device_id: string;

  @IsEnum(DevicePlatform)
  @IsNotEmpty()
  platform: string; // IOS, ANDROID, WEB, DESKTOP

  @IsOptional()
  @IsString()
  platform_version?: string;

  @IsNotEmpty({ message: 'push_token không được để trống' })
  @IsString()
  push_token: string;

  @IsOptional()
  @IsString()
  push_provider?: string;

  @IsOptional()
  @IsString()
  device_name?: string;

  @IsOptional()
  @IsString()
  device_model?: string;

  @IsOptional()
  @IsString()
  app_version?: string;
}
