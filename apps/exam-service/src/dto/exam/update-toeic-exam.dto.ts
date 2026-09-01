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
  @IsString()
  thumbnail_url?: string;
}
