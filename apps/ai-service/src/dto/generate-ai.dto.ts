/**
 * @file generate-ai.dto.ts
 * @description DTO định nghĩa và xác thực cấu trúc dữ liệu truyền tải qua API
 */

import { IsNotEmpty, IsString } from 'class-validator';

export class GenerateAiDto {
  @IsString({ message: 'Câu lệnh Prompt cho AI phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Câu lệnh Prompt cho AI không được để trống' })
  prompt: string;
}
