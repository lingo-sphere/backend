/**
 * @file create-toeic-question.dto.ts
 * @description DTO tạo câu hỏi bài thi TOEIC kèm các đáp án lựa chọn
 */

import { Type } from 'class-transformer';
import { IsArray, IsNotEmpty, IsNumber, IsOptional, IsString, ValidateNested } from 'class-validator';
import { ToeicQuestionOptionDto } from '@apps/exam-service/src/dto/question/toeic-question-option.dto';

export class CreateToeicQuestionDto {
  @IsNotEmpty({ message: 'part_id không được để trống' })
  @IsString()
  part_id: string;

  @IsNotEmpty({ message: 'part_number không được để trống' })
  @IsNumber()
  part_number: number;

  @IsOptional()
  @IsString()
  question_type?: string;

  @IsOptional()
  @IsString()
  question_text_en?: string;

  @IsOptional()
  @IsString()
  question_text_vi?: string;

  @IsOptional()
  @IsString()
  instruction_en?: string;

  @IsArray({ message: 'options phải là danh sách lựa chọn A, B, C, D' })
  @ValidateNested({ each: true })
  @Type(() => ToeicQuestionOptionDto)
  options: ToeicQuestionOptionDto[];

  @IsNotEmpty({ message: 'correct_option không được để trống' })
  @IsString()
  correct_option: string;

  @IsOptional()
  @IsString()
  explanation_en?: string;

  @IsOptional()
  @IsString()
  explanation_vi?: string;

  @IsOptional()
  @IsString()
  difficulty_level?: string;

  @IsOptional()
  @IsString()
  skill_type?: string;

  @IsOptional()
  @IsString()
  topic_id?: string;

  @IsOptional()
  @IsString()
  grammar_point_id?: string;

  @IsOptional()
  @IsArray()
  lexical_item_ids?: string[];

  @IsOptional()
  @IsString()
  audio_media_id?: string;

  @IsOptional()
  @IsString()
  image_media_id?: string;

  @IsOptional()
  @IsString()
  passage_id?: string;
}
