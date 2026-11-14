/**
 * @file grammar-point-admin.dto.ts
 * @description DTOs phục vụ các API Quản trị (Admin) Chủ điểm Lý thuyết Ngữ pháp
 */

import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsArray,
  ValidateNested,
  IsNumber,
  IsBoolean,
  Min,
  Max,
  Matches,
  ArrayUnique,
  ArrayMaxSize,
} from 'class-validator';
import { Type, Transform } from 'class-transformer';
import { PartialType } from '@nestjs/mapped-types';

export class GrammarFormulaDetailExampleDto {
  @IsString()
  @IsNotEmpty()
  sentence_en: string;

  @IsString()
  @IsNotEmpty()
  sentence_vi: string;

  @IsString()
  @IsOptional()
  highlight?: string;
}

export class GrammarFormulaDetailDto {
  @IsString()
  @IsNotEmpty()
  form_type: string;

  @IsString()
  @IsNotEmpty()
  form_label: string;

  @IsString()
  @IsNotEmpty()
  pattern: string;

  @IsString()
  @IsOptional()
  explanation?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => GrammarFormulaDetailExampleDto)
  @IsOptional()
  examples: GrammarFormulaDetailExampleDto[] = [];
}

export class GrammarPracticeLinkDto {
  @IsString()
  @Matches(/^[A-Z][A-Z0-9_]{1,99}$/)
  topic_code: string;

  @IsOptional() @IsString()
  scope_vi?: string;

  @IsOptional() @IsString()
  scope_en?: string;
}

export class CreateGrammarPointAdminDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ArrayUnique((link: GrammarPracticeLinkDto) => link.topic_code)
  @ValidateNested({ each: true })
  @Type(() => GrammarPracticeLinkDto)
  practice_links?: GrammarPracticeLinkDto[];

  @IsString()
  @IsNotEmpty()
  title_en: string;

  @IsString()
  @IsNotEmpty()
  title_vi: string;

  @IsString()
  @IsNotEmpty()
  slug: string;

  @IsString()
  @IsNotEmpty()
  category: string;

  @IsString()
  @IsNotEmpty()
  cefr_level: string;

  @IsString()
  @IsOptional()
  image_url?: string;

  @IsString()
  @IsOptional()
  description_en?: string;

  @IsString()
  @IsOptional()
  description_vi?: string;

  @IsString()
  @IsOptional()
  rule_en?: string;

  @IsString()
  @IsOptional()
  rule_vi?: string;

  @IsString()
  @IsOptional()
  structure_form?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => GrammarFormulaDetailDto)
  @IsOptional()
  formula_details: GrammarFormulaDetailDto[] = [];

  @IsString()
  @IsOptional()
  common_mistakes?: string;

  @IsString()
  @IsOptional()
  usage_notes?: string;

  @IsNumber()
  @IsOptional()
  @Min(0)
  @Max(990)
  toeic_relevance?: number = 0;

  @IsBoolean()
  @IsOptional()
  is_featured?: boolean = false;

  @IsBoolean()
  @IsOptional()
  is_published?: boolean = true;
}

export class UpdateGrammarPointAdminDto extends PartialType(CreateGrammarPointAdminDto) {}

export class GrammarAdminQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(100)
  limit: number = 20;

  @IsString()
  @IsOptional()
  search?: string;

  @IsString()
  @IsOptional()
  category?: string;

  @IsString()
  @IsOptional()
  cefr_level?: string;

  @IsOptional()
  @Transform(({ value }) => {
    if (value === 'true' || value === true) return true;
    if (value === 'false' || value === false) return false;
    return undefined;
  })
  is_published?: boolean;

  @IsOptional()
  @Transform(({ value }) => {
    if (value === 'true' || value === true) return true;
    if (value === 'false' || value === false) return false;
    return undefined;
  })
  is_featured?: boolean;
}

