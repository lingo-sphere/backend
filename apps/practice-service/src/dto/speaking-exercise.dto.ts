/**
 * @file speaking-exercise.dto.ts
 * @description DTO bài tập luyện nói và chấm điểm phát âm
 */

import { IsArray, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateSpeakingExerciseDto {
  @IsNotEmpty()
  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  title_vi?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsNotEmpty()
  @IsString()
  exercise_type: string;

  @IsOptional()
  @IsString()
  prompt_text_en?: string;

  @IsOptional()
  @IsString()
  prompt_text_vi?: string;

  @IsOptional()
  @IsString()
  prompt_media_id?: string;

  @IsOptional()
  @IsString()
  reference_media_id?: string;

  @IsOptional()
  @IsString()
  source_text?: string;

  @IsOptional()
  @IsArray()
  target_lexical_item_ids?: string[];

  @IsOptional()
  @IsArray()
  expected_keywords?: string[];

  @IsOptional()
  preparation_time_seconds?: number;

  @IsOptional()
  response_time_seconds?: number;
}

export class SubmitSpeakingAttemptDto {
  @IsNotEmpty()
  exercise_id: string;

  @IsOptional()
  session_id?: string;

  @IsNotEmpty({ message: 'recording_media_id không được để trống' })
  @IsString()
  recording_media_id: string;

  @IsOptional()
  recording_duration_seconds?: number;

  @IsOptional()
  @IsString()
  transcription?: string;

  @IsOptional()
  pronunciation_score?: number;

  @IsOptional()
  fluency_score?: number;

  @IsOptional()
  overall_score?: number;
}
