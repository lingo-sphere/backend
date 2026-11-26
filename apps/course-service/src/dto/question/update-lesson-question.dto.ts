/**
 * @file update-lesson-question.dto.ts
 * @description DTO xác thực dữ liệu khi cập nhật câu hỏi bài học
 */

import { Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { LessonQuestionType } from '@apps/course-service/src/schemas/lesson-question.schema';
import { QuestionOptionDto } from '@apps/course-service/src/dto/question/question-option.dto';

export class UpdateLessonQuestionDto {
  @IsOptional()
  @IsEnum(LessonQuestionType)
  question_type?: string;

  @IsOptional()
  @IsString()
  audio_url?: string;

  @IsOptional()
  @IsString()
  image_url?: string;

  @IsOptional()
  @IsString()
  prompt?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QuestionOptionDto)
  options?: QuestionOptionDto[];

  @IsOptional()
  @IsString()
  correct_option?: string;

  @IsOptional()
  @IsString()
  explanation?: string;

  @IsOptional()
  @IsNumber()
  order_index?: number;
  @IsOptional()
  @IsString()
  domain?: string;

  @IsOptional()
  @IsString()
  skill_type?: string;

  @IsOptional()
  @IsString()
  context_id?: string;

  @IsOptional()
  @IsString()
  grammar_knowledge_id?: string;

  @IsOptional()
  @IsString()
  exercise_type?: string;

}
