/**
 * @file grammar-point.dto.ts
 * @description DTO định nghĩa điểm ngữ pháp và công thức liên quan
 */

import { IsArray, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { GrammarExample } from '@apps/vocabulary-service/src/schemas/grammar-point.schema';

export class CreateGrammarPointDto {
  @IsNotEmpty({ message: 'Tên tiếng Anh không được để trống' })
  @IsString()
  name_en: string;

  @IsNotEmpty({ message: 'Tên tiếng Việt không được để trống' })
  @IsString()
  name_vi: string;

  @IsOptional()
  @IsString()
  slug?: string;

  @IsNotEmpty()
  @IsString()
  grammar_type: string;

  @IsNotEmpty()
  @IsString()
  cefr_level: string;

  @IsOptional()
  @IsString()
  description_en?: string;

  @IsOptional()
  @IsString()
  description_vi?: string;

  @IsOptional()
  @IsString()
  rule_en?: string;

  @IsOptional()
  @IsString()
  rule_vi?: string;

  @IsOptional()
  @IsString()
  structure_form?: string;

  @IsOptional()
  @IsString()
  usage_notes?: string;

  @IsOptional()
  @IsString()
  common_mistakes?: string;

  @IsOptional()
  @IsArray()
  examples?: GrammarExample[];
}
