/**
 * @file create-lesson-question.dto.ts
 * @description DTO xác thực dữ liệu khi tạo câu hỏi trắc nghiệm/bài tập cho bài học
 */

import { Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { LessonQuestionType } from '@apps/course-service/src/schemas/lesson-question.schema';
import { QuestionOptionDto } from '@apps/course-service/src/dto/question/question-option.dto';

export class CreateLessonQuestionDto {
  @IsNotEmpty({ message: 'Loại câu hỏi không được để trống' })
  @IsEnum(LessonQuestionType, {
    message: 'question_type phải là MULTIPLE_CHOICE, FILL_IN_BLANK hoặc AUDIO_LISTENING',
  })
  question_type: string;

  @IsOptional()
  @IsString()
  audio_url?: string;

  @IsOptional()
  @IsString()
  image_url?: string;

  @IsNotEmpty({ message: 'Nội dung câu hỏi (prompt) không được để trống' })
  @IsString()
  prompt: string;

  @IsArray({ message: 'options phải là danh sách mảng' })
  @ValidateNested({ each: true })
  @Type(() => QuestionOptionDto)
  options: QuestionOptionDto[];

  @IsNotEmpty({ message: 'Đáp án đúng (correct_option) không được để trống' })
  @IsString()
  correct_option: string;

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
