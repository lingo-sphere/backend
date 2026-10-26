/**
 * @file ipa-symbol.dto.ts
 * @description DTO quản lý bảng ký hiệu ngữ âm quốc tế IPA
 */

import { IsArray, IsEmpty, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Min, ArrayUnique } from 'class-validator';

export class UploadIpaAudioDto {
  @IsNotEmpty()
  @IsString()
  symbol_id: string;

  @IsNotEmpty()
  @IsString()
  audio_type: 'symbol' | 'example';
}

export class UpdateIpaSymbolDto {
  @IsEmpty({ message: 'Không được thay đổi ký hiệu IPA' })
  symbol?: never;

  @IsOptional() @IsIn(['VOWEL', 'CONSONANT', 'DIPHTHONG']) symbol_type?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) @ArrayUnique() related_symbols?: string[];
  @IsOptional() @IsInt() @Min(0) expected_revision?: number;
  @IsOptional()
  @IsString()
  description_en?: string;

  @IsOptional()
  @IsString()
  description_vi?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  example_word?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  example_word_ipa?: string;

  // Direct R2 path cho IPA symbol
  @IsOptional()
  @IsString()
  audio_url?: string;

  @IsOptional()
  @IsString()
  audio_url_us?: string;

  @IsOptional()
  @IsString()
  audio_url_uk?: string;

  // Direct R2 path cho example word
  @IsOptional()
  @IsString()
  example_audio_url?: string;

  @IsOptional()
  @IsString()
  example_audio_url_us?: string;

  @IsOptional()
  @IsString()
  example_audio_url_uk?: string;

  @IsOptional()
  @IsIn(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'])
  cefr_min_level?: string;

  @IsOptional()
  @IsIn(['ACTIVE', 'INACTIVE'])
  status?: string;
}

/**
 * Response DTO - trả về trực tiếp audio URLs (direct R2)
 */
export class IpaSymbolResponseDto {
  id: string;
  symbol: string;
  symbol_type: string;
  description_en?: string;
  description_vi?: string;
  example_word: string;
  example_word_ipa: string;
  audio_url?: string;
  audio_url_us?: string;
  audio_url_uk?: string;
  example_audio_url?: string;
  example_audio_url_us?: string;
  example_audio_url_uk?: string;
  related_symbols: string[];
  cefr_min_level?: string;
  status: string;
}
