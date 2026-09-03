/**
 * @file ai-translation.dto.ts
 * @description DTO dịch thuật ngữ cảnh và giải thích ngữ pháp bằng AI
 */

import { IsBoolean, IsOptional, IsString } from 'class-validator';

export class TranslateTextDto {
  @IsOptional()
  @IsString()
  source_text?: string;

  @IsOptional()
  @IsString()
  text?: string;

  @IsOptional()
  @IsString()
  source_language?: string;

  @IsOptional()
  @IsString()
  source_lang?: string;

  @IsOptional()
  @IsString()
  target_language?: string;

  @IsOptional()
  @IsString()
  target_lang?: string;

  @IsOptional()
  @IsString()
  requested_tone?: string;

  @IsOptional()
  @IsBoolean()
  explain_context?: boolean;
}
