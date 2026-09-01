/**
 * @file spaced-repetition.dto.ts
 * @description DTO thuật toán lặp lại ngắt quãng củng cố trí nhớ
 */

import { IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';
import { SrsContentType } from '@apps/practice-service/src/schemas/spaced-repetition-schedule.schema';

export class CreateSrsItemDto {
  @IsNotEmpty()
  @IsEnum(SrsContentType)
  content_type: string;

  @IsNotEmpty()
  @IsString()
  content_id: string;

  @IsOptional()
  @IsString()
  deck_id?: string;

  @IsOptional()
  meaning_index?: number;
}

export class SubmitSrsReviewDto {
  @IsNotEmpty()
  @IsString()
  srs_id: string;

  @IsNotEmpty()
  @IsNumber()
  @Min(0)
  @Max(5)
  grade: number;
}
