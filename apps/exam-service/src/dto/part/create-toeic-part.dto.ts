/**
 * @file create-toeic-part.dto.ts
 * @description DTO tạo cấu hình phần thi TOEIC (Part 1 - Part 7)
 */

import { IsBoolean, IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';
import { ToeicSection } from '@apps/exam-service/src/schemas/toeic-part.schema';

export class CreateToeicPartDto {
  @IsNotEmpty()
  @IsNumber()
  part_number: number;

  @IsNotEmpty()
  @IsEnum(ToeicSection)
  section: string;

  @IsNotEmpty()
  @IsString()
  name_en: string;

  @IsNotEmpty()
  @IsString()
  name_vi: string;

  @IsOptional()
  @IsString()
  description_en?: string;

  @IsOptional()
  @IsString()
  description_vi?: string;

  @IsNotEmpty()
  @IsString()
  question_type: string;

  @IsOptional()
  @IsNumber()
  standard_question_count?: number;

  @IsOptional()
  @IsBoolean()
  has_audio?: boolean;

  @IsOptional()
  @IsBoolean()
  has_image?: boolean;

  @IsOptional()
  @IsBoolean()
  has_passage?: boolean;

  @IsOptional()
  @IsNumber()
  display_order?: number;
}
