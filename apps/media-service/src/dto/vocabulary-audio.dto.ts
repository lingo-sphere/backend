/**
 * @file vocabulary-audio.dto.ts
 * @description DTO cho vocabulary audio generation - Media Service xử lý TTS cho từ vựng
 */

import { IsArray, IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';

// ==================== VOCABULARY AUDIO GENERATION ====================

export enum VoiceAccent {
  US = 'us',
  UK = 'uk',
  AU = 'au',
}

export enum VoiceGender {
  MALE = 'male',
  FEMALE = 'female',
  NEUTRAL = 'neutral',
}

export class GenerateVocabularyAudioDto {
  @IsNotEmpty({ message: 'Từ vựng không được để trống' })
  @IsString()
  word: string;

  @IsOptional()
  @IsEnum(VoiceAccent)
  accent?: VoiceAccent;

  @IsOptional()
  @IsEnum(VoiceGender)
  gender?: VoiceGender;

  @IsOptional()
  @IsString()
  cefr_level?: string;

  @IsOptional()
  @IsNumber()
  speed?: number;

  @IsOptional()
  @IsNumber()
  pitch?: number;

  @IsOptional()
  @IsString()
  source_service?: string;

  @IsOptional()
  @IsString()
  source_context?: string;
}

export class GenerateVocabularyAudioResultDto {
  success: boolean;
  word: string;
  accent: string;
  audio_url_us?: string;
  audio_url_uk?: string;
  audio_url_au?: string;
  duration_ms_us?: number;
  duration_ms_uk?: number;
  duration_ms_au?: number;
  error?: string;
}

// ==================== BATCH VOCABULARY AUDIO GENERATION ====================

export class BatchGenerateVocabularyAudioDto {
  @IsArray()
  @IsNotEmpty({ message: 'Danh sách từ vựng không được để trống' })
  items: GenerateVocabularyAudioDto[];
}

export class BatchGenerateVocabularyAudioResultDto {
  total: number;
  success: number;
  failed: number;
  results: GenerateVocabularyAudioResultDto[];
}

// ==================== UPLOAD AUDIO FOR VOCABULARY ====================

export class UploadVocabularyAudioDto {
  @IsNotEmpty({ message: 'Từ vựng không được để trống' })
  @IsString()
  word: string;

  @IsNotEmpty({ message: 'Accent không được để trống' })
  @IsString()
  accent: string;

  @IsOptional()
  @IsString()
  cefr_level?: string;

  @IsOptional()
  @IsString()
  source_service?: string;

  @IsOptional()
  @IsString()
  source_context?: string;
}
