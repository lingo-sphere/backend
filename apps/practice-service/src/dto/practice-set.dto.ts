/**
 * @file practice-set.dto.ts
 * @description DTO bộ đề luyện tập kỹ năng
 */

import { IsArray, IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { PracticeDomain } from '@apps/practice-service/src/schemas/practice-set.schema';

export class CreatePracticeSetDto {
  @IsNotEmpty({ message: 'Tên bộ câu hỏi không được để trống' })
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  name_vi?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  description_vi?: string;

  @IsOptional()
  @IsString()
  set_type?: string;

  @IsNotEmpty({ message: 'Lĩnh vực kỹ năng không được để trống' })
  @IsEnum(PracticeDomain)
  domain: string;

  @IsOptional()
  @IsString()
  toeic_skill?: string;

  @IsOptional()
  @IsString()
  difficulty_level?: string;

  @IsOptional()
  @IsString()
  cefr_level?: string;

  @IsOptional()
  @IsArray()
  tags?: string[];
}
