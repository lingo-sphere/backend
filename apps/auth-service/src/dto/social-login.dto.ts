/**
 * @file social-login.dto.ts
 * @description DTO đăng nhập qua tài khoản mạng xã hội (Google, Facebook...)
 */

import { IsEnum, IsNotEmpty, IsString } from 'class-validator';
import { AuthProvider } from '@apps/auth-service/src/schemas/auth-account.schema';

export class SocialLoginDto {
  @IsEnum(AuthProvider, { message: 'Nhà cung cấp không hợp lệ (hỗ trợ GOOGLE, FACEBOOK)' })
  @IsNotEmpty({ message: 'Nhà cung cấp không được để trống' })
  provider: AuthProvider;

  @IsString({ message: 'Token xác thực phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Token xác thực không được để trống' })
  token: string;
}

