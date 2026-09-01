/**
 * @file register.dto.ts
 * @description DTO xác thực thông tin đăng ký tài khoản mới
 */

import { IsEmail, IsEnum, IsNotEmpty, IsOptional, IsString, MinLength } from 'class-validator';
import { UserRole } from '@apps/auth-service/src/schemas/auth-account.schema';

export class RegisterDto {
  @IsEmail({}, { message: 'Địa chỉ Email không đúng định dạng' })
  @IsNotEmpty({ message: 'Email không được để trống' })
  email: string;

  @IsString({ message: 'Mật khẩu phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Mật khẩu không được để trống' })
  @MinLength(6, { message: 'Mật khẩu phải chứa ít nhất 6 ký tự' })
  password: string;

  @IsString({ message: 'Họ và tên phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Họ và tên không được để trống' })
  full_name: string;

  @IsEnum(UserRole, { message: 'Vai trò (role) không hợp lệ (STUDENT, INSTRUCTOR, ADMIN)' })
  @IsOptional()
  role?: UserRole;
}
