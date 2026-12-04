/**
 * @file speaking-exercise.dto.ts
 * @description DTO cho bài tập nói
 */

import { IsArray, IsBoolean, IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';
import { Transform, Type } from 'class-transformer';

export class CreateSpeakingExerciseDto {
  @IsNotEmpty() @IsString() title: string;
  @IsOptional() @IsString() title_vi?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() description_vi?: string;
  @IsNotEmpty() @IsString() exercise_type: string;
  @IsOptional() @IsString() context_id?: string;
  @IsOptional() @IsArray() context_path?: string[];
  @IsOptional() @IsString() prompt_text_en?: string;
  @IsOptional() @IsString() prompt_text_vi?: string;
  @IsOptional() @IsString() prompt_media_id?: string;
  @IsOptional() @IsString() reference_media_id?: string;
  @IsOptional() @IsString() source_text?: string;
  @IsOptional() @IsString() source_text_vi?: string;
  @IsOptional() @IsArray() target_lexical_item_ids?: string[];
  @IsOptional() @IsArray() target_phonetics_knowledge_ids?: string[];
  @IsOptional() @IsArray() target_grammar_knowledge_ids?: string[];
  @IsOptional() @IsArray() expected_keywords?: string[];
  @IsOptional() @IsArray() expected_structure?: string[];
  @IsOptional() rubric?: { pronunciation?: number; fluency?: number; vocabulary?: number; grammar?: number; coherence?: number };
  @IsOptional() @IsNumber() max_score?: number;
  @IsOptional() @IsNumber() preparation_time_seconds?: number;
  @IsOptional() @IsNumber() response_time_seconds?: number;
  @IsOptional() @IsString() difficulty_level?: string;
  @IsOptional() @IsString() cefr_level?: string;
  @IsOptional() @IsNumber() estimated_minutes?: number;
  @IsOptional() @IsString() creator_id?: string;
  @IsOptional() dialogue_scenario?: any;
  @IsOptional() tiered_time_limits?: any;
}

export class SubmitSpeakingAttemptDto {
  @IsOptional() @Transform(({ value }) => value === 'true' ? true : value === 'false' ? false : value) @IsBoolean() async_grading?: boolean;
  @IsOptional() @IsString() recording_session_id?: string;
  @IsOptional() @IsString() recording_take_id?: string;
  @IsOptional() @IsString() request_id?: string;
  @IsOptional() @IsString() mime_type?: string;
  @IsNotEmpty() @IsString() exercise_id: string;
  @IsOptional() @IsString() session_id?: string;
  @IsOptional() @IsString() recording_media_id?: string;
  @IsOptional() @IsString() audio_data?: string; // Base64 audio data URL (data:audio/wav;base64,...)
  @IsOptional() @Type(() => Number) @IsNumber() recording_duration_seconds?: number;
  @IsOptional() @Type(() => Number) @IsNumber() preparation_time_seconds?: number;
  @IsOptional() @IsString() transcription?: string;
  @IsOptional() @IsNumber() pronunciation_score?: number;
  @IsOptional() @IsNumber() fluency_score?: number;
  @IsOptional() @IsNumber() grammar_score?: number;
  @IsOptional() @IsNumber() vocabulary_score?: number;
  @IsOptional() @IsNumber() coherence_score?: number;
  @IsOptional() @IsNumber() content_score?: number;
  @IsOptional() @IsNumber() overall_score?: number;
  @IsOptional() @IsString() difficulty_chosen?: string;
  @IsOptional() @IsArray() dialogue_turns_results?: any[];
}
