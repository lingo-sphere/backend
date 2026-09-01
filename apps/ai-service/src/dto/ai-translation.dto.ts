/**
 * @file ai-translation.dto.ts
 * @description DTO dịch thuật ngữ cảnh và giải thích ngữ pháp bằng AI
 */

import { IsBoolean, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class TranslateTextDto {
  @IsNotEmpty({ message: 'source_text không được để trống' })
  @IsString()
  source_text: string;

  @IsOptional()
  @IsString()
  source_language?: string;

  @IsOptional()
  @IsString()
  target_language?: string;

  @IsOptional()
  @IsString()
  requested_tone?: string;

  @IsOptional()
  @IsBoolean()
  explain_context?: boolean;
}
