/**
 * @file ipa-symbol.dto.ts
 * @description DTO quản lý bảng ký hiệu ngữ âm quốc tế IPA và âm mẫu
 */

import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { IpaSymbolType } from '@apps/vocabulary-service/src/schemas/ipa-symbol.schema';

export class CreateIpaSymbolDto {
  @IsNotEmpty()
  @IsString()
  symbol: string;

  @IsNotEmpty()
  @IsEnum(IpaSymbolType)
  symbol_type: string;

  @IsOptional()
  @IsString()
  description_en?: string;

  @IsOptional()
  @IsString()
  description_vi?: string;

  @IsNotEmpty()
  @IsString()
  example_word: string;

  @IsNotEmpty()
  @IsString()
  example_word_ipa: string;

  @IsOptional()
  @IsString()
  audio_url?: string;

  @IsOptional()
  @IsString()
  example_audio_url?: string;
}
