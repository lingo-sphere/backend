/**
 * @file reading.dto.ts
 * @description DTO cho bài tập đọc hiểu
 */

import { IsArray, IsDateString, IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateReadingPassageDto {
  @IsNotEmpty({ message: 'Tiêu đề không được để trống' })
  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  title_vi?: string;

  @IsNotEmpty({ message: 'Nội dung không được để trống' })
  @IsString()
  content: string;

  @IsOptional()
  @IsString()
  content_summary?: string;

  @IsOptional()
  @IsString()
  source?: string;

  @IsOptional()
  @IsString()
  source_url?: string;

  @IsOptional()
  @IsString()
  author?: string;

  @IsOptional()
  @IsDateString()
  published_date?: string;

  @IsOptional()
  @IsString()
  context_id?: string;

  @IsOptional()
  @IsArray()
  context_path?: string[];

  @IsOptional()
  @IsString()
  difficulty_level?: string;

  @IsOptional()
  @IsString()
  cefr_level?: string;

  @IsOptional()
  @IsArray()
  tags?: string[];

  @IsOptional()
  @IsString()
  media_id?: string;

  @IsOptional()
  @IsString()
  media_type?: string;

  @IsOptional()
  @IsString()
  creator_id?: string;
}

export class UpdateReadingPassageDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  title_vi?: string;

  @IsOptional()
  @IsString()
  content?: string;

  @IsOptional()
  @IsString()
  content_summary?: string;

  @IsOptional()
  @IsString()
  difficulty_level?: string;

  @IsOptional()
  @IsString()
  cefr_level?: string;

  @IsOptional()
  @IsArray()
  tags?: string[];

  @IsOptional()
  @IsString()
  status?: string;
}

export class CreateReadingQuestionDto {
  @IsNotEmpty()
  @IsString()
  passage_id: string;

  @IsNotEmpty()
  @IsNumber()
  question_number: number;

  @IsNotEmpty()
  @IsString()
  question_type: string;

  @IsNotEmpty()
  @IsString()
  exercise_type: string;

  @IsOptional()
  @IsNumber()
  line_start?: number;

  @IsOptional()
  @IsNumber()
  line_end?: number;

  @IsOptional()
  @IsNumber()
  paragraph_index?: number;

  @IsNotEmpty()
  @IsString()
  question_text: string;

  @IsOptional()
  @IsString()
  question_text_vi?: string;

  @IsOptional()
  @IsString()
  instruction?: string;

  @IsOptional()
  @IsString()
  instruction_vi?: string;

  @IsOptional()
  @IsArray()
  options?: Array<{ key: string; text: string; is_correct?: boolean }>;

  @IsNotEmpty()
  @IsString()
  correct_answer: string;

  @IsOptional()
  @IsString()
  explanation?: string;

  @IsOptional()
  @IsString()
  explanation_vi?: string;

  @IsOptional()
  @IsArray()
  alternative_answers?: string[];

  @IsOptional()
  @IsString()
  target_skill?: string;

  @IsOptional()
  @IsString()
  grammar_knowledge_id?: string;

  @IsOptional()
  @IsArray()
  vocabulary_ids?: string[];

  @IsOptional()
  @IsString()
  context_id?: string;

  @IsOptional()
  @IsArray()
  context_path?: string[];

  @IsOptional()
  @IsString()
  difficulty_level?: string;

  @IsOptional()
  @IsString()
  cefr_level?: string;

  @IsOptional()
  @IsString()
  creator_id?: string;
}

export class SubmitReadingAttemptDto {
  @IsNotEmpty()
  @IsString()
  passage_id: string;

  @IsOptional()
  @IsString()
  session_id?: string;

  @IsNotEmpty()
  @IsArray()
  answers: Array<{
    question_id: string;
    user_answer: string;
    time_spent_seconds: number;
  }>;
}

export class GetPassagesDto {
  @IsOptional()
  @IsString()
  context_id?: string;

  @IsOptional()
  @IsString()
  difficulty_level?: string;

  @IsOptional()
  @IsString()
  cefr_level?: string;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  limit?: number;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  page?: number;
}
