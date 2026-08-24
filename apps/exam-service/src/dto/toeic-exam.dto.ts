import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { ExamType } from '@apps/exam-service/src/schemas/toeic-exam.schema';
import { AttemptType } from '@apps/exam-service/src/schemas/exam-attempt.schema';

export class CreateToeicExamDto {
  @IsNotEmpty({ message: 'Tiêu đề đề thi không được để trống' })
  @IsString()
  title: string;

  @IsNotEmpty({ message: 'Mã đề thi (code) không được để trống' })
  @IsString()
  code: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(ExamType)
  exam_type?: string;

  @IsOptional()
  @IsString()
  skills_enabled?: string;

  @IsOptional()
  @IsNumber()
  release_year?: number;

  @IsOptional()
  @IsString()
  exam_series?: string;

  @IsOptional()
  @IsBoolean()
  is_official?: boolean;

  @IsOptional()
  @IsNumber()
  listening_duration_minutes?: number;

  @IsOptional()
  @IsNumber()
  reading_duration_minutes?: number;

  @IsOptional()
  @IsNumber()
  duration_minutes?: number;

  @IsOptional()
  @IsNumber()
  total_questions?: number;

  @IsOptional()
  @IsNumber()
  target_score?: number;

  @IsOptional()
  @IsString()
  thumbnail_url?: string;
}

export class UpdateToeicExamDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(ExamType)
  exam_type?: string;

  @IsOptional()
  @IsNumber()
  target_score?: number;

  @IsOptional()
  @IsBoolean()
  is_published?: boolean;

  @IsOptional()
  @IsString()
  thumbnail_url?: string;
}

export class StartExamAttemptDto {
  @IsOptional()
  @IsEnum(AttemptType)
  attempt_type?: string;

  @IsOptional()
  @IsNumber()
  target_part?: number;

  @IsOptional()
  @IsArray()
  target_parts?: number[];
}

export class SubmitAnswerItemDto {
  @IsNotEmpty({ message: 'question_id không được để trống' })
  @IsString()
  question_id: string;

  @IsOptional()
  @IsString()
  selected_option?: string; // "A", "B", "C", "D" hoặc rỗng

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
