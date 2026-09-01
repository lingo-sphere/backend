/**
 * @file submit-lesson-quiz.dto.ts
 * @description DTO nộp bài kiểm tra trắc nghiệm nhanh của bài học
 */

import { Type } from 'class-transformer';
import { IsArray, IsNotEmpty, IsNumber, IsOptional, IsString, ValidateNested } from 'class-validator';

export class QuizAnswerItemDto {
  @IsNotEmpty({ message: 'question_id không được để trống' })
  @IsString()
  question_id: string;

  @IsNotEmpty({ message: 'selected_option không được để trống' })
  @IsString()
  selected_option: string;
}

export class SubmitLessonQuizDto {
  @IsArray({ message: 'answers phải là danh sách các câu trả lời' })
  @ValidateNested({ each: true })
  @Type(() => QuizAnswerItemDto)
  answers: QuizAnswerItemDto[];

  @IsOptional()
  @IsNumber()
  time_spent_seconds?: number;
}
