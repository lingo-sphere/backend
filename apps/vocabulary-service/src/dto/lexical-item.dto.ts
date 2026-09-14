/**
 * @file lexical-item.dto.ts
 * @description DTO quản lý mục từ vựng, phiên âm và ví dụ thực tế
 */

import { IsArray, IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString, IsEnum, Min, Max } from 'class-validator';
import { Transform, Type } from 'class-transformer';

// ==================== LEXICAL ITEM DTOs ====================

export class CreateLexicalItemDto {
  @IsNotEmpty({ message: 'Từ vựng không được để trống' })
  @IsString()
  word: string;

  @IsOptional()
  @IsString()
  lexical_type?: string;

  // word_type được chỉ định ở cấp Meaning (part_of_speech), không phải cấp LexicalItem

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
  @IsInt()
  frequency_rank?: number;

  @IsOptional()
  @IsArray()
  meanings?: CreateMeaningDto[];
}

export class UpdateLexicalItemDto {
  @IsOptional()
  @IsString()
  word?: string;

  @IsOptional()
  @IsString()
  lexical_type?: string;

  // word_type được chỉ định ở cấp Meaning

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
  @IsInt()
  frequency_rank?: number;

  @IsOptional()
  @IsBoolean()
  is_verified?: boolean;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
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
  lexical_type?: string;

  @IsOptional()
  @IsString()
  word_type?: string;

  @IsOptional()
  @IsString()
  topic_id?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @IsOptional()
  @IsString()
  sort_by?: 'word' | 'created_at' | 'frequency_rank';

  @IsOptional()
  @IsString()
  sort_order?: 'asc' | 'desc';
}

export class GetByLexicalTypeDto {
  @IsNotEmpty()
  @IsString()
  lexical_type: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}

export class GetByCefrLevelDto {
  @IsNotEmpty()
  @IsString()
  cefr_level: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}

export class GetRandomWordsDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  count?: number = 10;

  @IsOptional()
  @IsString()
  cefr_level?: string;

  @IsOptional()
  @IsString()
  word_type?: string;

  @IsOptional()
  @IsString()
  lexical_type?: string;

  @IsOptional()
  @IsBoolean()
  exclude_learned?: boolean;
}

// ==================== MEANING DTOs ====================

export class CreateMeaningDto {
  @IsOptional()
  @IsString()
  part_of_speech?: string;

  @IsNotEmpty({ message: 'Định nghĩa tiếng Anh không được để trống' })
  @IsString()
  definition_en: string;

  @IsNotEmpty({ message: 'Định nghĩa tiếng Việt không được để trống' })
  @IsString()
  definition_vi: string;

  @IsOptional()
  @IsString()
  short_meaning_vi?: string;

  @IsOptional()
  @IsString()
  definition_note?: string;

  @IsOptional()
  @IsString()
  cefr_level?: string;

  @IsOptional()
  @IsString()
  domain?: string;
}

export class UpdateMeaningDto {
  @IsOptional()
  @IsString()
  part_of_speech?: string;

  @IsOptional()
  @IsString()
  definition_en?: string;

  @IsOptional()
  @IsString()
  definition_vi?: string;

  @IsOptional()
  @IsString()
  short_meaning_vi?: string;

  @IsOptional()
  @IsString()
  definition_note?: string;

  @IsOptional()
  @IsString()
  cefr_level?: string;

  @IsOptional()
  @IsString()
  domain?: string;

  @IsOptional()
  @IsBoolean()
  is_primary?: boolean;

  @IsOptional()
  @IsString()
  status?: string;
}

export class ReorderMeaningsDto {
  @IsArray()
  @IsNotEmpty()
  meaning_ids: string[];
}

// ==================== EXAMPLE DTOs ====================

export class CreateExampleDto {
  @IsNotEmpty({ message: 'Câu tiếng Anh không được để trống' })
  @IsString()
  sentence_en: string;

  @IsOptional()
  @IsString()
  sentence_vi?: string;

  @IsOptional()
  @IsString()
  usage_notes?: string;

  @IsOptional()
  @IsString()
  difficulty_level?: string;
}

export class UpdateExampleDto {
  @IsOptional()
  @IsString()
  sentence_en?: string;

  @IsOptional()
  @IsString()
  sentence_vi?: string;

  @IsOptional()
  @IsString()
  usage_notes?: string;

  @IsOptional()
  @IsString()
  difficulty_level?: string;

  @IsOptional()
  @IsString()
  audio_url?: string;

  @IsOptional()
  @IsBoolean()
  is_verified?: boolean;
}

// ==================== INGESTION DTOs ====================

export class IngestVocabularyDto {
  @IsNotEmpty({ message: 'Từ vựng không được để trống' })
  @IsString()
  word: string;

  @IsOptional()
  @IsString()
  lexical_type?: string;

  @IsOptional()
  @IsString()
  phrase_type?: string;

  @IsOptional()
  @IsString()
  word_type?: string;

  @IsOptional()
  @IsString()
  cefr_level?: string;

  @IsOptional()
  @IsInt()
  frequency_rank?: number;

  @IsOptional()
  @IsString()
  source?: string;

  @IsOptional()
  @IsBoolean()
  skip_existing?: boolean;
}

export class IngestVocabularyResultDto {
  success: boolean;
  lexical_item_id?: string;
  word?: string;
  dictionary_found?: boolean;
  meanings_count?: number;
  audio_us_url?: string;
  audio_uk_url?: string;
  error?: string;
}

export class BatchIngestVocabularyDto {
  @IsArray()
  @IsNotEmpty({ message: 'Danh sách từ vựng không được để trống' })
  items: IngestVocabularyDto[];
}

export class BatchIngestVocabularyResultDto {
  total: number;
  success: number;
  failed: number;
  skipped: number;
  results: IngestVocabularyResultDto[];
}

// ==================== PAGINATION RESULT ====================

export class PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  total_pages: number;
  has_next: boolean;
  has_prev: boolean;
}
