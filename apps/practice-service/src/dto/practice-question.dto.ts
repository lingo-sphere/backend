/**
 * @file practice-question.dto.ts
 * @description DTO câu hỏi bài tập thực hành
 */

import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { PracticeQuestionType } from '@apps/practice-service/src/schemas/practice-question.schema';

export class CreatePracticeQuestionDto {
  @IsOptional()
  @IsString()
  set_id?: string;

  @IsNotEmpty({ message: 'Loại câu hỏi không được để trống' })
  @IsEnum(PracticeQuestionType)
  question_type: string;

  @IsNotEmpty({ message: 'Domain không được để trống' })
  @IsString()
  domain: string;

  @IsNotEmpty({ message: 'Nội dung câu hỏi tiếng Anh không được để trống' })
  @IsString()
  question_text_en: string;

  @IsOptional()
  @IsString()
  question_text_vi?: string;

  @IsOptional()
  @IsString()
  instruction_en?: string;

  @IsOptional()
  @IsString()
  instruction_vi?: string;

  @IsOptional()
  @IsString()
  media_id?: string;

  @IsOptional()
  @IsString()
  media_type?: string;

  @IsOptional()
  question_data?: Record<string, any>;

  @IsOptional()
  @IsString()
  difficulty_level?: string;

  @IsOptional()
  @IsString()
  cefr_level?: string;

  @IsOptional()
  @IsString()
  lexical_item_id?: string;

  @IsOptional()
  @IsString()
  grammar_point_id?: string;

  @IsOptional()
  @IsString()
  topic_id?: string;

  @IsOptional()
  @IsString()
  ipa_symbol_id?: string;
}
