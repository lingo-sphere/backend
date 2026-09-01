/**
 * @file heartbeat.dto.ts
 * @description DTO gửi tín hiệu sống (heartbeat) định kỳ của microservice
 */

import { IsInt, IsNotEmpty, IsString, Max, Min } from 'class-validator';

export class HeartbeatDto {
  @IsString({ message: 'Tên dịch vụ phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Tên dịch vụ không được để trống' })
  name: string;

  @IsString({ message: 'Host dịch vụ phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Host dịch vụ không được để trống' })
  host: string;

  @IsInt({ message: 'Cổng Port dịch vụ phải là số nguyên' })
  @Min(1, { message: 'Port phải từ 1 đến 65535' })
  @Max(65535, { message: 'Port phải từ 1 đến 65535' })
  port: number;
}
