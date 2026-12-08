// DTO cập nhật tùy chọn nhận thông báo và cấu hình kênh của người dùng.

import { NotificationCategory } from '@apps/notification-service/src/schemas/notification.schema';
import {
  IsBoolean,
  IsObject,
  IsOptional,
  IsString,
  ValidateBy,
} from 'class-validator';

export class UpdateUserPreferenceDto {
  @IsOptional()
  @IsBoolean()
  all_notifications_enabled?: boolean;

  @IsOptional()
  @IsBoolean()
  marketing_enabled?: boolean;

  @IsOptional()
  @IsObject()
  @ValidateBy({
    name: 'notificationCategories',
    validator: {
      validate: (value: unknown) =>
        typeof value === 'object' &&
        value !== null &&
        !Array.isArray(value) &&
        Object.entries(value).every(
          ([key, enabled]) =>
            Object.values(NotificationCategory).includes(
              key as NotificationCategory,
            ) && typeof enabled === 'boolean',
        ),
    },
  })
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
