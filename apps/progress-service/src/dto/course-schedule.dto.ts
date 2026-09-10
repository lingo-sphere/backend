// DTO xử lý thiết lập và cập nhật lịch nhắc học riêng cho từng khóa học.

import { IsArray, IsBoolean, IsInt, IsOptional, IsString, Matches, Max, Min } from 'class-validator';

export class UpdateCourseScheduleDto {
  @IsBoolean({ message: 'Trạng thái bật nhắc nhở phải là kiểu boolean' })
  @IsOptional()
  is_reminder_enabled?: boolean;

  @IsString({ message: 'Giờ nhắc nhở phải là chuỗi định dạng HH:mm' })
  @Matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, {
    message: 'Giờ nhắc nhở phải có định dạng hợp lệ (HH:mm)',
  })
  @IsOptional()
  reminder_time?: string;

  @IsArray({ message: 'Danh sách ngày nhắc học phải là mảng' })
  @IsString({ each: true, message: 'Mỗi ngày nhắc học phải là chuỗi' })
  @IsOptional()
  reminder_days?: string[];

  @IsInt({ message: 'Thời lượng buổi học phải là số nguyên phút' })
  @Min(5, { message: 'Thời lượng buổi học tối thiểu là 5 phút' })
  @Max(240, { message: 'Thời lượng buổi học tối đa là 240 phút' })
  @IsOptional()
  study_duration_minutes?: number;

  @IsBoolean({ message: 'Tùy chọn nhận email phải là kiểu boolean' })
  @IsOptional()
  is_email_notification_enabled?: boolean;
}
