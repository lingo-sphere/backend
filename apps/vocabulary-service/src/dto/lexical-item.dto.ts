/**
 * @file lexical-item.dto.ts
 * @description DTO quản lý mục từ vựng, phiên âm và ví dụ thực tế
 */

import { IsArray, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateLexicalItemDto {
  @IsNotEmpty({ message: 'Từ vựng không được để trống' })
  @IsString()
  word: string;

  @IsNotEmpty({ message: 'Loại từ không được để trống' })
  @IsString()
  word_type: string;

  @IsOptional()
  @IsString()
  cefr_level?: string;

  @IsOptional()
  @IsString()
  pronunciation_us?: string;

  @IsOptional()
  @IsString()
  pronunciation_uk?: string;

  @IsOptional()
  @IsString()
  audio_url_us?: string;

  @IsOptional()
  @IsString()
  audio_url_uk?: string;

  @IsOptional()
  syllables?: number;

  @IsOptional()
  @IsString()
  stress_pattern?: string;

  @IsOptional()
  @IsArray()
  meanings?: Array<{
    part_of_speech?: string;
    definition_en: string;
    definition_vi: string;
    short_meaning_vi?: string;
    examples?: string[];
    synonyms?: string[];
    antonyms?: string[];
    collocations?: string[];
  }>;
}

export class SearchVocabularyDto {
  @IsOptional()
  @IsString()
  q?: string;

  @IsOptional()
  @IsString()
  cefr_level?: string;

  @IsOptional()
  @IsString()
  topic_id?: string;
}
