/**
 * @file audio-pronunciation.dto.ts
 * @description DTO quản lý file âm thanh phát âm từ vựng
 */

import { IsEnum, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { AudioSourceType } from '@apps/media-service/src/schemas/audio-pronunciation.schema';

export class CreateAudioPronunciationDto {
  @IsEnum(AudioSourceType, { message: 'source_type không hợp lệ' })
  @IsNotEmpty()
  source_type: string;

  @IsNotEmpty({ message: 'source_id không được để trống' })
  @IsString()
  source_id: string;

  @IsNotEmpty({ message: 'text không được để trống' })
  @IsString()
  text: string;

  @IsOptional()
  @IsString()
  ipa_notation?: string;

  @IsOptional()
  @IsString()
  language_code?: string;

  @IsOptional()
  @IsString()
  voice_id?: string;

  @IsOptional()
  @IsString()
  voice_type?: string;

  @IsOptional()
  @IsNumber()
  speed?: number;

  @IsOptional()
  @IsNumber()
  pitch?: number;

  @IsOptional()
  @IsString()
  media_file_id?: string;

  @IsOptional()
  @IsInt()
  duration_ms?: number;

  @IsOptional()
  @IsInt()
  file_size_bytes?: number;
}

export class GenerateTtsDto {
  @IsNotEmpty({ message: 'text không được để trống' })
  @IsString()
  text: string;

  @IsOptional()
  @IsString()
  language_code?: string;

  @IsOptional()
  @IsString()
  voice_id?: string;

  @IsOptional()
  @IsString()
  source_service?: string;

  @IsOptional()
  @IsString()
  source_context?: string;
}
