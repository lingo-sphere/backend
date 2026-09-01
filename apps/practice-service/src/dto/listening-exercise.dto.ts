/**
 * @file listening-exercise.dto.ts
 * @description DTO bài tập luyện nghe và điền từ
 */

import { IsArray, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateListeningExerciseDto {
  @IsNotEmpty()
  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  title_vi?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsNotEmpty({ message: 'media_id không được để trống' })
  @IsString()
  media_id: string;

  @IsOptional()
  @IsString()
  media_type?: string;

  @IsOptional()
  duration_seconds?: number;

  @IsOptional()
  @IsString()
  transcript?: string;

  @IsOptional()
  toeic_part?: number;

  @IsOptional()
  @IsString()
  difficulty_level?: string;

  @IsOptional()
  @IsArray()
  target_lexical_item_ids?: string[];
}

export class CreateTranscriptSegmentDto {
  @IsNotEmpty()
  exercise_id: string;

  @IsNotEmpty()
  segment_index: number;

  @IsNotEmpty()
  start_time: number;

  @IsNotEmpty()
  end_time: number;

  @IsNotEmpty()
  text_en: string;

  @IsOptional()
  text_vi?: string;

  @IsOptional()
  speaker?: string;
}

export class SubmitListeningDictationDto {
  @IsNotEmpty()
  exercise_id: string;

  @IsOptional()
  config_id?: string;

  @IsOptional()
  current_difficulty?: string;

  @IsNotEmpty()
  @IsArray()
  answers: Array<{
    blank_id: string;
    segment_id: string;
    user_answer: string;
    hints_used?: number;
    time_spent?: number;
  }>;
}
