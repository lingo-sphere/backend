/**
 * @file notification.dto.ts
 * @description DTO gửi và quản lý thông báo người dùng
 */

import { IsArray, IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { NotificationCategory } from '@apps/notification-service/src/schemas/notification.schema';

export class CreateNotificationDto {
  @IsNotEmpty({ message: 'recipient_id không được để trống' })
  @IsString()
  recipient_id: string;

  @IsOptional()
  @IsString()
  recipient_type?: string;

  @IsNotEmpty({ message: 'notification_type không được để trống' })
  @IsString()
  notification_type: string;

  @IsOptional()
  @IsEnum(NotificationCategory)
  notification_category?: string;

  @IsOptional()
  @IsArray()
  channels?: string[];

  @IsNotEmpty({ message: 'Tiêu đề thông báo không được để trống' })
  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  title_vi?: string;

  @IsNotEmpty({ message: 'Nội dung thông báo không được để trống' })
  @IsString()
  content: string;

  @IsOptional()
  @IsString()
  content_vi?: string;

  @IsOptional()
  data?: Record<string, any>;

  @IsOptional()
  @IsString()
  action_type?: string;

  @IsOptional()
  @IsString()
  action_url?: string;

  @IsOptional()
  @IsString()
  source_service?: string;

  @IsOptional()
  @IsString()
  source_type?: string;

  @IsOptional()
  @IsString()
  source_id?: string;

  @IsOptional()
  @IsString()
  priority?: string;
}
