/**
 * @file refresh-token.dto.ts
 * @description DTO làm mới Access Token bằng Refresh Token
 */

import { IsNotEmpty, IsString } from 'class-validator';

export class RefreshTokenDto {
  @IsString({ message: 'Refresh token phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Refresh token không được để trống' })
  refresh_token: string;
}
