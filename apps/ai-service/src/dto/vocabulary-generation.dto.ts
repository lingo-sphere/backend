/**
 * @file vocabulary-generation.dto.ts
 * @description DTO cho vocabulary content generation - AI Service xử lý tạo nội dung từ vựng
 */

import { IsArray, IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

// ==================== VOCABULARY CONTENT GENERATION ====================

export class DictionaryDefinition {
  @IsString()
  part_of_speech: string;

  @IsString()
  definition_en: string;

  @IsOptional()
  @IsString()
  example_en?: string;

  @IsArray()
  synonyms: string[];

  @IsArray()
  antonyms: string[];
}

export class GenerateVocabularyContentDto {
  @IsNotEmpty({ message: 'Từ vựng không được để trống' })
  @IsString()
  word: string;

  @IsOptional()
  @IsString()
  lexical_type?: string;

  @IsOptional()
  @IsEnum(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'])
  cefr_level?: string;

  @IsOptional()
  @IsString()
  phrase_type?: string;

  @IsOptional()
  @IsString()
  dictionary_data?: string; // JSON string of definitions for class-transformer compatibility
}

// Internal type used in service (not exposed via API)
export interface DictionaryData {
  definitions?: Array<{
    part_of_speech: string;
    definition_en: string;
    example_en?: string;
  }>;
}

export class AIMeaningContent {
  @IsNumber()
  meaning_order: number;

  @IsString()
  part_of_speech: string;

  @IsString()
  definition_en: string;

  @IsString()
  definition_vi: string;

  @IsString()
  short_meaning_vi: string;

  @IsString()
  example_en: string;

  @IsString()
  example_vi: string;

  @IsOptional()
  @IsArray()
  synonyms?: string[];

  @IsOptional()
  @IsArray()
  antonyms?: string[];

  @IsOptional()
  @IsArray()
  collocations?: string[];
}

export class GenerateVocabularyContentResultDto {
  success: boolean;
  word: string;
  meanings: AIMeaningContent[];
  lexical_type: string;
  cefr_level: string;
  error?: string;
}

// ==================== BATCH VOCABULARY GENERATION ====================

export class BatchGenerateVocabularyContentDto {
  @IsArray()
  @IsNotEmpty({ message: 'Danh sách từ vựng không được để trống' })
  @ValidateNested({ each: true })
  @Type(() => GenerateVocabularyContentDto)
  words: GenerateVocabularyContentDto[];
}

export class BatchGenerateVocabularyContentResultDto {
  total: number;
  success: number;
  failed: number;
  results: GenerateVocabularyContentResultDto[];
}
