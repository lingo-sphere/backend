// DTO kiểm tra dữ liệu đầu vào khi tạo và phát thông báo đa kênh cho người dùng.

import { ArrayMinSize, IsArray, IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { NotificationCategory } from '@apps/notification-service/src/schemas/notification.schema';

export enum NotificationChannel {
  IN_APP = 'IN_APP',
  PUSH = 'PUSH',
  EMAIL = 'EMAIL',
}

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
  @ArrayMinSize(1, { message: 'Vui lòng chọn ít nhất một kênh phát thông báo' })
  @IsEnum(NotificationChannel, { each: true, message: 'Kênh phát thông báo không hợp lệ' })
  channels?: NotificationChannel[];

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
  data?: Record<string, unknown>;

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
