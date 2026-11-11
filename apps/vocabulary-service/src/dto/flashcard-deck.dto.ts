/**
 * @file flashcard-deck.dto.ts
 * @description DTO quản lý bộ Flashcard từ vựng
 */

import { IsArray, IsNotEmpty, IsOptional, IsString, IsObject, IsInt, Min, IsBoolean } from 'class-validator';

export class CreateFlashcardDeckDto {
  @IsOptional() @IsBoolean() is_featured?: boolean;
  @IsOptional() @IsObject() settings?: Record<string, unknown>;
  @IsNotEmpty({ message: 'Tên bộ thẻ không được để trống' })
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  name_vi?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  description_vi?: string;

  @IsOptional()
  @IsString()
  topic_id?: string;

  @IsOptional()
  @IsString()
  cefr_level?: string;

  @IsOptional()
  @IsArray()
  tags?: string[];

  @IsOptional()
  @IsString()
  visibility?: string;
}

export class AddFlashcardDto {
  @IsNotEmpty()
  @IsString()
  lexical_item_id: string;

  @IsOptional() @IsInt() @Min(0)
  meaning_index?: number;

  @IsOptional()
  @IsString()
  front_text?: string;

  @IsOptional()
  @IsString()
  back_text?: string;

  @IsOptional()
  @IsString()
  front_media_id?: string;

  @IsOptional()
  @IsString()
  back_media_id?: string;

  @IsOptional()
  @IsString()
  user_notes?: string;
}

export class RateFlashcardDeckDto {
  @IsNotEmpty({ message: 'Số sao đánh giá không được để trống' })
  rating: number;

  @IsOptional()
  @IsString()
  review?: string;
}
