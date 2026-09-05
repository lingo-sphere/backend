/**
 * @file update-toeic-exam.dto.ts
 * @description DTO xác thực dữ liệu khi cập nhật thông tin đề thi TOEIC
 */

import { IsBoolean, IsEnum, IsNumber, IsOptional, IsString } from 'class-validator';
import { ExamType } from '@apps/exam-service/src/schemas/toeic-exam.schema';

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
  @IsBoolean()
  is_system_placement?: boolean;

  @IsOptional()
  @IsString()
  thumbnail_url?: string;

  @IsOptional()
  questions?: any[];

  @IsOptional()
  @IsString()
  audio_url?: string;

  @IsOptional()
  @IsNumber()
  total_questions?: number;

  @IsOptional()
  @IsNumber()
  duration_minutes?: number;

  @IsOptional()
  @IsNumber()
  passing_score?: number;

  @IsOptional()
  @IsString()
  skills_enabled?: string;

  @IsOptional()
  @IsString()
  placement_type?: string;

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
