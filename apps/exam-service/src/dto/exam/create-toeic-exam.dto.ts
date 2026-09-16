// DTO xác thực dữ liệu khi tạo đề thi TOEIC mới.

import { IsBoolean, IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';
import { ExamType } from '@apps/exam-service/src/schemas/toeic-exam.schema';

export class CreateToeicExamDto {
  @IsNotEmpty({ message: 'Tiêu đề đề thi không được để trống' })
  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  code?: string;

  @IsOptional()
  @IsString()
  type?: string;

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

  @IsOptional()
  questions?: any[];

  @IsOptional()
  @IsString()
  audio_url?: string;

  @IsOptional()
  @IsBoolean()
  is_system_placement?: boolean;

  @IsOptional()
  @IsBoolean()
  is_published?: boolean;

  @IsOptional()
  @IsString()
  placement_type?: string;

  @IsOptional()
  @IsNumber()
  passing_score?: number;

  @IsOptional()
  @IsString()
  course_id?: string;

  @IsOptional()
  @IsString()
  course_title?: string;

  @IsOptional()
  @IsString()
  module_id?: string;

  @IsOptional()
  @IsString()
  module_title?: string;

  @IsOptional()
  @IsString()
  author_id?: string;
}
