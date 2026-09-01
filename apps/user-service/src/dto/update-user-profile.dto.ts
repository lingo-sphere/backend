/**
 * @file update-user-profile.dto.ts
 * @description DTO xác thực dữ liệu khi cập nhật thông tin cá nhân người dùng
 */

import { IsDateString, IsEnum, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { Gender } from '@apps/user-service/src/schemas/user-profile.schema';

export class UpdateUserProfileDto {
  @IsString({ message: 'Họ và tên phải là chuỗi ký tự' })
  @IsOptional()
  full_name?: string;

  @IsString({ message: 'Đường dẫn ảnh đại diện phải là chuỗi ký tự' })
  @IsOptional()
  avatar_url?: string;

  @IsString({ message: 'Số điện thoại phải là chuỗi ký tự' })
  @IsOptional()
  phone_number?: string;

  @IsEnum(Gender, { message: 'Giới tính phải là MALE, FEMALE hoặc OTHER' })
  @IsOptional()
  gender?: Gender;

  @IsDateString({}, { message: 'Ngày sinh phải là định dạng ngày hợp lệ (YYYY-MM-DD)' })
  @IsOptional()
  date_of_birth?: string;

  @IsInt({ message: 'Điểm TOEIC mục tiêu phải là số nguyên' })
  @Min(10, { message: 'Điểm TOEIC mục tiêu tối thiểu là 10' })
  @Max(990, { message: 'Điểm TOEIC mục tiêu tối đa là 990' })
  @IsOptional()
  target_toeic_score?: number;

  @IsInt({ message: 'Mục tiêu học tập hàng ngày phải là số nguyên' })
  @Min(1, { message: 'Mục tiêu học tập tối thiểu là 1 phút/ngày' })
  @IsOptional()
  learning_goal_minutes_per_day?: number;

  @IsString({ message: 'Tiểu sử cá nhân phải là chuỗi ký tự' })
  @IsOptional()
  bio?: string;
}
