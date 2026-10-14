/**
 * @file listening-part1.dto.ts
 * @description DTO cho tạo bài Listening Part 1 (Picture Description)
 */

import { IsArray, IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export class ListeningPart1OptionDto {
  @IsString()
  @IsNotEmpty()
  key: string;  // "A", "B", "C", "D"

  @IsString()
  @IsNotEmpty()
  text: string;  // Nội dung option

  @IsNumber()
  is_correct: boolean;  // Có phải đáp án đúng không
}

export class CreateListeningPart1Dto {
  @IsString()
  @IsNotEmpty()
  transcript: string;  // Text để TTS đọc (A. ... B. ... C. ... D. ...)

  @IsString()
  @IsNotEmpty()
  question_text_en: string;  // Câu hỏi tiếng Anh

  @IsOptional()
  @IsString()
  question_text_vi?: string;  // Câu hỏi tiếng Việt

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ListeningPart1OptionDto)
  options: ListeningPart1OptionDto[];  // 4 đáp án

  @IsString()
  @IsNotEmpty()
  explanation: string;  // Giải thích tiếng Anh

  @IsOptional()
  @IsString()
  explanation_vi?: string;  // Giải thích tiếng Việt

  @IsOptional()
  @IsEnum(['EASY', 'MEDIUM', 'HARD'])
  difficulty_level?: 'EASY' | 'MEDIUM' | 'HARD';

  @IsOptional()
  @IsEnum(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'])
  cefr_level?: 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

  @IsOptional()
  @IsNumber()
  toeic_part?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  topic_tags?: string[];
}

export class ListeningPart1ResponseDto {
  success: boolean;
  listening_exercise_id: string;
  practice_item_id: string;
  image_media_id: string;
  audio_media_id: string;
  image_url: string;
  audio_url: string;
  duration_seconds: number;
  error?: string;
}
