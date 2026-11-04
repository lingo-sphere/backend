/**
 * @file start-remedial.dto.ts
 * =============================================================================
 * DTO - START REMEDIAL SESSION
 * =============================================================================
 *
 * ENGLISH:
 *   DTO for starting a remedial practice session from user's mistakes.
 *
 * VIETNAMESE:
 *   DTO để bắt đầu một phiên luyện tập remedial từ mistakes của user.
 *
 * =============================================================================
 */

import { IsArray, IsNotEmpty, IsNumber, IsOptional, IsString, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';

export class StartRemedialDto {
  @IsNotEmpty({ message: 'Danh sách mistake IDs không được trống' })
  @IsArray()
  @IsString({ each: true })
  mistake_ids: string[];

  @IsOptional()
  @IsNumber()
  @Min(5)
  @Max(20)
  @Type(() => Number)
  question_count?: number = 10;

  @IsOptional()
  @IsString()
  source_type?: string;

  @IsOptional()
  @IsString()
  source_id?: string;

  @IsOptional()
  @IsString()
  source_title?: string;
}

export class StartRemedialByTargetDto {
  @IsNotEmpty({ message: 'Domain không được trống' })
  @IsString()
  domain: string;

  @IsOptional()
  @IsString()
  exercise_type?: string;

  @IsOptional()
  @IsString()
  context_id?: string;

  @IsOptional()
  @IsString()
  grammar_knowledge_id?: string;

  @IsOptional()
  @IsString()
  cefr_level?: string;

  @IsOptional()
  @IsNumber()
  @Min(5)
  @Max(20)
  @Type(() => Number)
  question_count?: number = 10;
}
