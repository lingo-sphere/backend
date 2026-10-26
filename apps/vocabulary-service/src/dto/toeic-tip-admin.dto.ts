/**
 * @file toeic-tip-admin.dto.ts
 * @description DTOs phục vụ các API Quản trị (Admin) Bí quyết / Mẹo làm bài TOEIC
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
} from 'class-validator';
import { Type, Transform } from 'class-transformer';
import { PartialType } from '@nestjs/mapped-types';

export class ToeicTipExampleAdminDto {
  @IsString()
  @IsNotEmpty()
  question: string;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  options: string[] = [];

  @IsString()
  @IsNotEmpty()
  correct_answer: string;

  @IsString()
  @IsNotEmpty()
  explanation: string;
}

export class CreateToeicTipAdminDto {
  @IsString()
  @IsNotEmpty()
  title: string;

  @IsString()
  @IsNotEmpty()
  skill: string;

  @IsString()
  @IsOptional()
  part?: string;

  @IsString()
  @IsNotEmpty()
  summary: string;

  @IsString()
  @IsNotEmpty()
  content_markdown: string;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  traps: string[] = [];

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  key_takeaways: string[] = [];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ToeicTipExampleAdminDto)
  @IsOptional()
  examples: ToeicTipExampleAdminDto[] = [];

  @IsString()
  @IsOptional()
  image_url?: string;

  @IsNumber()
  @IsOptional()
  order: number = 0;

  @IsBoolean()
  @IsOptional()
  is_published: boolean = true;
}

export class UpdateToeicTipAdminDto extends PartialType(CreateToeicTipAdminDto) {}

export class ToeicTipAdminQueryDto {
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
  skill?: string;

  @IsString()
  @IsOptional()
  part?: string;

  @IsOptional()
  @Transform(({ value }) => {
    if (value === 'true' || value === true) return true;
    if (value === 'false' || value === false) return false;
    return undefined;
  })
  is_published?: boolean;
}

