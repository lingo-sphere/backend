/**
 * @file verify-email.dto.ts
 * @description DTO xác thực địa chỉ email tài khoản
 */

import { IsEmail, IsNotEmpty, IsOptional, IsString, Length } from 'class-validator';

export class VerifyEmailOtpDto {
  @IsEmail({}, { message: 'Địa chỉ Email không đúng định dạng' })
  @IsNotEmpty({ message: 'Email không được để trống' })
  email: string;

  @IsString({ message: 'Mã OTP phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Mã OTP không được để trống' })
  @Length(6, 6, { message: 'Mã OTP phải gồm đúng 6 chữ số' })
  otp: string;
}

export class VerifyEmailTokenDto {
  @IsString({ message: 'Token xác thực phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Token xác thực không được để trống' })
  token: string;

  @IsString()
  @IsOptional()
  email?: string;
}

export class ResendVerificationOtpDto {
  @IsEmail({}, { message: 'Địa chỉ Email không đúng định dạng' })
  @IsNotEmpty({ message: 'Email không được để trống' })
  email: string;
}
