/**
 * @file toeic-question-option.dto.ts
 * @description DTO định nghĩa lựa chọn câu trả lời đề thi TOEIC
 */

import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class ToeicQuestionOptionDto {
  @IsNotEmpty()
  @IsString()
  key: string;

  @IsNotEmpty()
  @IsString()
  text_en: string;

  @IsOptional()
  @IsString()
  text_vi?: string;
}
