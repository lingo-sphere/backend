/**
 * @file question-option.dto.ts
 * @description DTO định nghĩa cấu trúc đáp án lựa chọn câu hỏi (A, B, C, D)
 */

import { IsNotEmpty, IsString } from 'class-validator';

export class QuestionOptionDto {
  @IsNotEmpty({ message: 'Khóa lựa chọn (A, B, C, D) không được để trống' })
  @IsString()
  key: string;

  @IsNotEmpty({ message: 'Nội dung lựa chọn không được để trống' })
  @IsString()
  text: string;
}
