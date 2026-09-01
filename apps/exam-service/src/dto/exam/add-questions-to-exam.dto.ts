/**
 * @file add-questions-to-exam.dto.ts
 * @description DTO gán danh sách câu hỏi vào đề thi TOEIC
 */

import { Type } from 'class-transformer';
import { IsArray, IsNotEmpty, IsNumber, IsOptional, IsString, ValidateNested } from 'class-validator';

export class AddExamQuestionItemDto {
  @IsNotEmpty()
  @IsString()
  question_id: string;

  @IsNotEmpty()
  @IsNumber()
  question_number: number;

  @IsNotEmpty()
  @IsNumber()
  part_number: number;

  @IsOptional()
  @IsNumber()
  order_index?: number;

  @IsOptional()
  @IsNumber()
  group_index?: number;
}

export class AddQuestionsToExamDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AddExamQuestionItemDto)
  items: AddExamQuestionItemDto[];
}
