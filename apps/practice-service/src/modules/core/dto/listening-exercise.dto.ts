/**
 * @file listening-exercise.dto.ts
 * @description DTO cho bài tập nghe
 */

import { IsArray, IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';

export class CreateListeningExerciseDto {
  @IsNotEmpty() @IsString() title: string;
  @IsOptional() @IsString() title_vi?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() description_vi?: string;
  @IsOptional() @IsString() exercise_type?: string;
  @IsOptional() @IsString() context_id?: string;
  @IsOptional() @IsArray() context_path?: string[];
  @IsOptional() @IsString() audio_url?: string;
  @IsOptional() @IsString() audio_type?: string;
  @IsOptional() @IsString() transcript_text?: string;
  @IsOptional() @IsString() cefr_level?: string;
  @IsOptional() @IsString() difficulty_level?: string;
  @IsOptional() @IsArray() target_phonemes?: string[];
  @IsOptional() @IsNumber() total_duration_seconds?: number;
  @IsOptional() @IsArray() instructions?: string[];
  @IsOptional() rubric?: { [key: string]: number };
  @IsOptional() @IsArray() tags?: string[];
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsString() creator_id?: string;
}

export class CreateTranscriptSegmentDto {
  @IsNotEmpty() @IsString() exercise_id: string;
  @IsNotEmpty() @IsNumber() segment_index: number;
  @IsNotEmpty() @IsNumber() start_time: number;
  @IsNotEmpty() @IsNumber() end_time: number;
  @IsNotEmpty() @IsString() text: string;
  @IsOptional() @IsString() text_vi?: string;
  @IsOptional() @IsString() speaker?: string;
  @IsOptional() @IsArray() words?: Array<{ word: string; start: number; end: number }>;
}

export class SubmitListeningDictationDto {
  @IsNotEmpty() @IsString() exercise_id: string;
  @IsOptional() @IsString() session_id?: string;
  @IsNotEmpty() @IsArray() answers: Array<{
    blank_index: number;
    user_answer: string;
  }>;
  @IsOptional() @IsNumber() time_spent_seconds?: number;
}
