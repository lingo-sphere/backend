/**
 * @file create-toeic-passage.dto.ts
 * @description DTO tạo đoạn văn bản hoặc audio/hình ảnh bài đọc TOEIC
 */

import { IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';
import { PassageType } from '@apps/exam-service/src/schemas/toeic-passage.schema';

export class CreateToeicPassageDto {
  @IsNotEmpty()
  @IsString()
  part_id: string;

  @IsNotEmpty()
  @IsEnum(PassageType)
  passage_type: string;

  @IsOptional()
  @IsString()
  title?: string;

  @IsNotEmpty()
  @IsString()
  content_en: string;

  @IsOptional()
  @IsString()
  content_vi?: string;

  @IsOptional()
  @IsString()
  transcript_en?: string;

  @IsOptional()
  @IsString()
  transcript_vi?: string;

  @IsOptional()
  @IsString()
  audio_media_id?: string;

  @IsOptional()
  @IsString()
  image_media_id?: string;

  @IsOptional()
  @IsNumber()
  question_count?: number;
}
