/**
 * @file submit-exam-attempt.dto.ts
 * @description DTO nộp bài thi TOEIC kèm danh sách đáp án đã chọn
 */

import { Type } from 'class-transformer';
import { IsArray, IsNotEmpty, IsNumber, IsOptional, IsString, ValidateNested } from 'class-validator';

export class SubmitAnswerItemDto {
  @IsNotEmpty({ message: 'question_id không được để trống' })
  @IsString()
  question_id: string;

  @IsOptional()
  @IsString()
  selected_option?: string;

  @IsOptional()
  @IsNumber()
  confidence_level?: number;

  @IsOptional()
  @IsNumber()
  answer_time_seconds?: number;
}

export class SubmitExamAttemptDto {
  @IsArray({ message: 'answers phải là danh sách mảng câu trả lời' })
  @ValidateNested({ each: true })
  @Type(() => SubmitAnswerItemDto)
  answers: SubmitAnswerItemDto[];

  @IsOptional()
  @IsNumber()
  time_spent_seconds?: number;
}
