/**
 * @file vocabulary-ingestion.dto.ts
 * @description DTO cho vocabulary ingestion - giao tiếp với AI Service và Media Service
 */

import { IsArray, IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

// ==================== INGESTION REQUEST/RESPONSE ====================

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
  @ValidateNested({ each: true })
  @Type(() => IngestVocabularyDto)
  items: IngestVocabularyDto[];
}

export class BatchIngestVocabularyResultDto {
  total: number;
  success: number;
  failed: number;
  skipped: number;
  results: IngestVocabularyResultDto[];
}

// ==================== AI CONTENT RESPONSE ====================

export class AIMeaningContent {
  meaning_order: number;
  part_of_speech: string;
  definition_en: string;
  definition_vi: string;
  short_meaning_vi: string;
  example_en: string;
  example_vi: string;
}

export class AIContentResponse {
  success: boolean;
  word: string;
  meanings: AIMeaningContent[];
  lexical_type: string;
  cefr_level: string;
  error?: string;
}

// ==================== AUDIO RESPONSE ====================

export class VocabularyAudioResponse {
  success: boolean;
  word: string;
  accent: string;
  audio_url_us?: string;
  audio_url_uk?: string;
  duration_ms_us?: number;
  duration_ms_uk?: number;
  error?: string;
}

// ==================== DICTIONARY DATA ====================

export class DictionaryDefinition {
  part_of_speech: string;
  definition_en: string;
  example_en?: string;
  synonyms: string[];
  antonyms: string[];
}

export class DictionaryResult {
  word: string;
  word_type?: string;
  pronunciation_us?: string;
  pronunciation_uk?: string;
  syllables?: number;
  stress_pattern?: string;
  definitions: DictionaryDefinition[];
}
