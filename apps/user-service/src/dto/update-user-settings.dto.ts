// DTO xác thực dữ liệu khi cập nhật cài đặt ứng dụng của người dùng.

import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsTimeZone,
  Matches,
  Min,
} from 'class-validator';

export class UpdateUserSettingsDto {
  @IsString({ message: 'Thời gian nhắc nhở phải là chuỗi ký tự' })
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: 'Thời gian nhắc nhở phải đúng định dạng HH:MM (Ví dụ: 08:30)',
  })
  @IsOptional()
  reminder_time?: string;

  @IsArray({ message: 'Các ngày nhắc nhở phải là mảng chuỗi' })
  @IsIn(
    ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN', 'ALL', 'daily', 'everyday'],
    { each: true },
  )
  @IsOptional()
  reminder_days?: string[];

  @IsBoolean({ message: 'Bật/tắt lịch nhắc nhở phải là kiểu Boolean' })
  @IsOptional()
  is_reminder_enabled?: boolean;

  @IsInt({ message: 'Thời lượng học mỗi ngày phải là số nguyên dương (phút)' })
  @Min(5, { message: 'Thời lượng học tối thiểu là 5 phút' })
  @IsOptional()
  study_duration_minutes?: number;

  @IsBoolean({
    message: 'Bật/tắt thông báo Email phải là kiểu Boolean (true/false)',
  })
  @IsOptional()
  is_email_notification_enabled?: boolean;

  @IsBoolean({
    message: 'Bật/tắt thông báo Push phải là kiểu Boolean (true/false)',
  })
  @IsOptional()
  is_push_notification_enabled?: boolean;

  @IsBoolean({
    message: 'Bật/tắt hiệu ứng âm thanh phải là kiểu Boolean (true/false)',
  })
  @IsOptional()
  sound_effects_enabled?: boolean;

  @IsOptional()
  @IsBoolean()
  auto_play_audio?: boolean;

  @IsOptional()
  @IsBoolean()
  exam_notification_enabled?: boolean;

  @IsOptional()
  @IsTimeZone()
  reminder_timezone?: string;

  @IsBoolean({
    message: 'Bật/tắt chế độ tối (Dark mode) phải là kiểu Boolean (true/false)',
  })
  @IsOptional()
  dark_mode_enabled?: boolean;
}
