/**
 * @file track-behavior.dto.ts
 * @description DTO ghi nhận hành vi học tập và thao tác của người dùng
 */

import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class TrackBehaviorDto {
  @IsNotEmpty({ message: 'event_type không được để trống' })
  @IsString()
  event_type: string;

  @IsOptional()
  event_data?: Record<string, any>;

  @IsOptional()
  session_duration_seconds?: number;

  @IsOptional()
  @IsString()
  platform?: string;

  @IsOptional()
  @IsString()
  device_type?: string;
}
