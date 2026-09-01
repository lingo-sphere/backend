/**
 * @file user-preference.dto.ts
 * @description DTO tùy chọn nhận thông báo của người dùng
 */

import { IsBoolean, IsOptional, IsString } from 'class-validator';

export class UpdateUserPreferenceDto {
  @IsOptional()
  @IsBoolean()
  all_notifications_enabled?: boolean;

  @IsOptional()
  @IsBoolean()
  marketing_enabled?: boolean;

  @IsOptional()
  category_settings?: Record<string, boolean>;

  @IsOptional()
  @IsBoolean()
  quiet_hours_enabled?: boolean;

  @IsOptional()
  @IsString()
  quiet_hours_start?: string;

  @IsOptional()
  @IsString()
  quiet_hours_end?: string;

  @IsOptional()
  @IsString()
  timezone?: string;

  @IsOptional()
  @IsBoolean()
  disable_weekends?: boolean;

  @IsOptional()
  @IsString()
  preferred_language?: string;

  @IsOptional()
  @IsBoolean()
  email_enabled?: boolean;

  @IsOptional()
  @IsString()
  email_frequency?: string;

  @IsOptional()
  @IsBoolean()
  sms_enabled?: boolean;

  @IsOptional()
  @IsBoolean()
  push_enabled?: boolean;
}
