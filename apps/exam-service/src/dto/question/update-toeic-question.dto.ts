/**
 * @file update-toeic-question.dto.ts
 * @description DTO cập nhật thông tin câu hỏi bài thi TOEIC
 */

import { Type } from 'class-transformer';
import { IsArray, IsOptional, IsString, ValidateNested } from 'class-validator';
import { ToeicQuestionOptionDto } from '@apps/exam-service/src/dto/question/toeic-question-option.dto';

export class UpdateToeicQuestionDto {
  @IsOptional()
  @IsString()
  question_text_en?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ToeicQuestionOptionDto)
  options?: ToeicQuestionOptionDto[];

  @IsOptional()
  @IsString()
  correct_option?: string;

  @IsOptional()
  @IsString()
  explanation_en?: string;

  @IsOptional()
  @IsString()
  difficulty_level?: string;
}
