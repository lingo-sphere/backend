/**
 * @file vocabulary.dto.ts
 * @description DTO cho vocabulary schema mới (gộp lexical_items, meanings, examples)
 */

import { IsOptional, IsString, IsInt, IsBoolean, IsArray, ValidateNested, Min } from 'class-validator';
import { Type } from 'class-transformer';

// Nested DTOs
export class VocabularyExampleDto {
  @IsOptional()
  @IsString()
  e?: string;  // sentence_en

  @IsOptional()
  @IsString()
  v?: string;  // sentence_vi
}

export class VocabularyMeaningDto {
  @IsOptional()
  o?: number;  // meaning_order

  @IsOptional()
  @IsString()
  p?: string;  // part_of_speech

  @IsOptional()
  @IsString()
  d?: string;  // definition_vi

  @IsOptional()
  @IsString()
  sm?: string; // short_meaning

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  syn?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  ant?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  col?: string[];

  @IsOptional()
  @IsBoolean()
  pri?: boolean;

  @IsOptional()
  @IsString()
  lvl?: string;

  @IsOptional()
  @IsString()
  dom?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => VocabularyExampleDto)
  ex?: VocabularyExampleDto[];
}

export class CreateVocabularyDto {
  @IsOptional()
  @IsString()
  w?: string;

  @IsOptional()
  @IsString()
  word?: string;

  @IsOptional()
  @IsString()
  wl?: string;

  @IsOptional()
  @IsString()
  s?: string;

  @IsOptional()
  @IsString()
  t?: string;

  @IsOptional()
  @IsString()
  lexical_type?: string;

  @IsOptional()
  @IsString()
  p?: string;

  @IsOptional()
  @IsString()
  pronunciation?: string;

  @IsOptional()
  @IsString()
  l?: string;

  @IsOptional()
  @IsString()
  cefr_level?: string;

  @IsOptional()
  @IsBoolean()
  r?: boolean;

  @IsOptional()
  @IsBoolean()
  is_root_word?: boolean;

  @IsOptional()
  @IsBoolean()
  v?: boolean;

  @IsOptional()
  @IsBoolean()
  is_verified?: boolean;

  @IsOptional()
  @IsBoolean()
  a?: boolean;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @IsOptional()
  @IsString()
  src?: string;

  @IsOptional()
  @IsString()
  source?: string;

  @IsOptional()
  @IsString()
  us?: string;

  @IsOptional()
  @IsString()
  audio_url_us?: string;

  @IsOptional()
  @IsString()
  uk?: string;

  @IsOptional()
  @IsString()
  audio_url_uk?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => VocabularyMeaningDto)
  m?: VocabularyMeaningDto[];

  @IsOptional()
  @IsArray()
  meanings?: any[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  topic_ids?: string[];
}

export class UpdateVocabularyDto {
  @IsOptional()
  @IsString()
  w?: string;

  @IsOptional()
  @IsString()
  word?: string;

  @IsOptional()
  @IsString()
  t?: string;

  @IsOptional()
  @IsString()
  lexical_type?: string;

  @IsOptional()
  @IsString()
  p?: string;

  @IsOptional()
  @IsString()
  pronunciation?: string;

  @IsOptional()
  @IsString()
  l?: string;

  @IsOptional()
  @IsString()
  cefr_level?: string;

  @IsOptional()
  @IsBoolean()
  v?: boolean;

  @IsOptional()
  @IsBoolean()
  a?: boolean;

  @IsOptional()
  @IsString()
  us?: string;

  @IsOptional()
  @IsString()
  audio_url_us?: string;

  @IsOptional()
  @IsString()
  uk?: string;

  @IsOptional()
  @IsString()
  audio_url_uk?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => VocabularyMeaningDto)
  m?: VocabularyMeaningDto[];

  @IsOptional()
  @IsArray()
  meanings?: any[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  topic_ids?: string[];
}

// Meaning DTOs
export class CreateMeaningDto {
  @IsString()
  p: string;  // part_of_speech

  @IsString()
  d: string;  // definition

  @IsOptional()
  @IsString()
  sm?: string;  // short_meaning

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  syn?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  ant?: string[];

  @IsOptional()
  @IsString()
  lvl?: string;

  @IsOptional()
  @IsString()
  dom?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => VocabularyExampleDto)
  ex?: VocabularyExampleDto[];
}

export class UpdateMeaningDto {
  @IsOptional()
  @IsString()
  p?: string;

  @IsOptional()
  @IsString()
  d?: string;

  @IsOptional()
  @IsString()
  sm?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  syn?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  ant?: string[];

  @IsOptional()
  @IsString()
  lvl?: string;

  @IsOptional()
  @IsString()
  dom?: string;
}

export class ReorderMeaningsDto {
  @IsArray()
  @IsString({ each: true })
  meaning_ids: string[];
}

// Example DTOs
export class CreateExampleDto {
  @IsString()
  e: string;  // sentence_en

  @IsOptional()
  @IsString()
  v?: string;  // sentence_vi
}

export class UpdateExampleDto {
  @IsOptional()
  @IsString()
  e?: string;

  @IsOptional()
  @IsString()
  v?: string;

  @IsOptional()
  @IsString()
  usage_notes?: string;

  @IsOptional()
  @IsString()
  difficulty_level?: string;
}

export class SearchVocabularyDto {
  @IsOptional()
  @IsString()
  q?: string;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsString()
  l?: string;

  @IsOptional()
  @IsString()
  cefr_level?: string;

  @IsOptional()
  @IsString()
  t?: string;

  @IsOptional()
  @IsString()
  lexical_type?: string;

  @IsOptional()
  @IsString()
  p?: string;

  @IsOptional()
  @IsString()
  part_of_speech?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number;

  @IsOptional()
  @IsString()
  sort_by?: string;

  @IsOptional()
  @IsString()
  sort_order?: 'asc' | 'desc';

  @IsOptional()
  @IsString()
  view?: 'full' | 'summary' | 'minimal';

  @IsOptional()
  @IsString()
  cursor?: string;
}

export class GetByLevelDto {
  @IsString()
  l: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number;
}

// ==================== LOOKUP DTOs ====================

export class LookupQueryDto {
  @IsOptional()
  @IsString()
  q?: string;  // query string

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  limit?: number;  // max results, default 8
}

// Lookup result item - lightweight for autocomplete
export class LookupResultItem {
  id: string;
  word: string;
  ipa?: string;
  pos: string[];  // part of speech array
  cefr?: string;
  meaning?: string;  // short meaning
  matchType: 'exact' | 'prefix' | 'fuzzy';
}

export class LookupResponse {
  query: string;
  results: LookupResultItem[];
  total: number;
}

// ==================== SEARCH HISTORY DTOs ====================

export class SearchHistoryQueryDto {
  @IsOptional()
  @IsInt()
  limit?: number;  // default 10
}

export class SaveSearchHistoryDto {
  @IsOptional()
  @IsString()
  vocabularyId?: string;

  @IsOptional()
  @IsString()
  searchQuery?: string;

  @IsOptional()
  @IsString()
  searchType?: string;  // 'EXACT', 'PREFIX', 'FUZZY'
}

export class SearchHistoryItem {
  _id: string;
  vocabularyId?: string;
  word?: string;
  ipa?: string;
  cefr?: string;
  searchQuery?: string;
  searchType?: string;
  searchedAt: Date;
}

export class SearchHistoryResponse {
  results: SearchHistoryItem[];
  total: number;
}

// Response types
export interface VocabularyResponse {
  _id: string;
  w: string;
  wl: string;
  s: string;
  t: string;
  p: string;
  l: string;
  r: boolean;
  v: boolean;
  a: boolean;
  src: string;
  us: string;
  uk: string;
  m: VocabularyMeaningDto[];
  meanings_count?: number;
  examples_count?: number;
  created_at: Date;
  updated_at: Date;
}

export interface PaginatedVocabularyResult {
  data: VocabularyResponse[];
  total: number;
  page: number;
  limit: number;
  total_pages: number;
  has_next: boolean;
  has_prev: boolean;
}

export interface VocabularyStats {
  total: number;
  byLevel: Record<string, number>;
  byType: Record<string, number>;
  totalMeanings: number;
  totalExamples: number;
}

// ==================== SAVED VOCABULARY DTOs ====================

export class SaveVocabularyDto {
  @IsString()
  lexical_item_id: string;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  meaning_index: number;
}

export class SaveVocabularyResponse {
  success: boolean;
  saved_id?: string;
  message?: string;
}

export class SavedVocabularyItemDto {
  saved_id: string;
  lexical_item_id: string;
  meaning_index: number;
  saved_at: Date;
}

export class SavedVocabularyDetailDto {
  saved_id: string;
  lexical_item_id: string;
  word: string;
  ipa?: string;
  part_of_speech: string;
  cefr?: string;
  meaning_index: number;
  meaning: string;
  examples: Array<{ en: string; vi?: string }>;
  audio_us?: string;
  audio_uk?: string;
  saved_at: Date;
}

export class GetSavedVocabularyQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  limit?: number = 20;
}

export class GetSavedVocabularyResponse {
  items: SavedVocabularyDetailDto[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
}
