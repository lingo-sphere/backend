import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class TrackBehaviorDto {
  @IsNotEmpty({ message: 'event_type không được để trống' })
  @IsString()
  event_type: string; // e.g. PRACTICE_START, PRACTICE_COMPLETE, LESSON_OPEN, VIDEO_WATCH, SEARCH

  @IsOptional()
  event_data?: Record<string, any>;

  @IsOptional()
  session_duration_seconds?: number;

  @IsOptional()
  @IsString()
  platform?: string; // WEB, MOBILE_IOS, MOBILE_ANDROID

  @IsOptional()
  @IsString()
  device_type?: string;
}
