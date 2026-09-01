/**
 * @file explain-mistakes.dto.ts
 * @description DTO gửi danh sách câu sai để AI phân tích và giải thích chi tiết
 */

import { IsArray, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class WrongQuestionItemDto {
  @IsOptional()
  question_number?: number;

  @IsNotEmpty()
  @IsString()
  question_text: string;

  @IsNotEmpty()
  @IsString()
  user_selected_answer: string;

  @IsNotEmpty()
  @IsString()
  correct_answer: string;

  @IsOptional()
  @IsString()
  category?: string;
}

export class ExplainTestMistakesDto {
  @IsOptional()
  @IsString()
  test_title?: string;

  @IsOptional()
  @IsString()
  test_type?: string;

  @IsArray()
  @IsNotEmpty()
  wrong_questions: WrongQuestionItemDto[];
}
