/**
 * @file create-user-profile.dto.ts
 * @description DTO xác thực dữ liệu khi khởi tạo hồ sơ người dùng
 */

import { IsEmail, IsNotEmpty, IsString } from 'class-validator';

export class CreateUserProfileDto {
  @IsString({ message: 'User ID phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'User ID không được để trống' })
  user_id: string;

  @IsEmail({}, { message: 'Email không đúng định dạng' })
  @IsNotEmpty({ message: 'Email không được để trống' })
  email: string;

  @IsString({ message: 'Họ và tên phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Họ và tên không được để trống' })
  full_name: string;

  role?: string;
  status?: string;
}
