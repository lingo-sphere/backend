/**
 * @file pronunciation.dto.ts
 * @description DTO cho bài tập phát âm/IPA
 */

import { IsArray, IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';

export class CreatePronunciationExerciseDto {
  @IsNotEmpty({ message: 'Tiêu đề không được để trống' })
  @IsString()
  title: string;

  @IsOptional() @IsString() title_vi?: string;
  @IsNotEmpty() @IsString() exercise_type: string;
  @IsOptional() @IsString() prompt_text?: string;
  @IsOptional() @IsString() prompt_text_vi?: string;
  @IsOptional() @IsString() instruction?: string;
  @IsOptional() @IsString() instruction_vi?: string;
  @IsOptional() @IsArray() target_phonemes?: string[];
  @IsOptional() @IsArray() target_words?: string[];
  @IsOptional() @IsString() target_ipa?: string;
  @IsOptional() @IsString() target_ipa_uk?: string;
  @IsOptional() @IsString() stress_pattern?: string;
  @IsOptional() @IsString() word_with_stress?: string;
  @IsOptional() @IsString() audio_id?: string;
  @IsOptional() @IsString() audio_type?: string;
  @IsOptional() @IsArray() options?: string[];
  @IsOptional() @IsString() correct_answer?: string;
  @IsOptional() minimal_pair?: { word_a: string; word_b: string; ipa_a: string; ipa_b: string; phoneme_contrast: string };
  @IsOptional() @IsString() lexical_item_id?: string;
  @IsOptional() @IsString() phonetics_knowledge_id?: string;
  @IsOptional() @IsString() context_id?: string;
  @IsOptional() @IsArray() context_path?: string[];
  @IsOptional() @IsString() difficulty_level?: string;
  @IsOptional() @IsString() cefr_level?: string;
  @IsOptional() rubric?: { pronunciation_score?: number; rhythm_score?: number; intonation_score?: number; clarity_score?: number; accuracy_score?: number };
  @IsOptional() @IsString() target_sentence?: string;
  @IsOptional() @IsString() target_sentence_vi?: string;
  @IsOptional() @IsString() creator_id?: string;
}

export class SubmitPronunciationAttemptDto {
  @IsNotEmpty() @IsString() exercise_id: string;
  @IsOptional() @IsString() session_id?: string;
  @IsOptional() @IsString() recording_media_id?: string;
  @IsOptional() @IsNumber() recording_duration_seconds?: number;
  @IsOptional() @IsString() user_transcription?: string;
  @IsOptional() @IsNumber() transcription_confidence?: number;
  @IsOptional() ai_evaluation?: {
    pronunciation_score?: number; rhythm_score?: number; intonation_score?: number;
    clarity_score?: number; overall_score?: number; feedback?: string;
    phoneme_accuracy?: Array<{ phoneme: string; expected: string; actual: string; is_correct: boolean }>;
    issues_detected?: string[]; improvement_tips?: string[];
  };
  @IsOptional() @IsString() user_guess?: string;
  @IsOptional() @IsString() user_selected_option?: string;
  @IsOptional() @IsNumber() preparation_time_seconds?: number;
  @IsOptional() @IsNumber() recording_time_seconds?: number;
  @IsOptional() @IsNumber() audio_replays_count?: number;
  @IsOptional() @IsNumber() time_spent_seconds?: number;
  @IsOptional() @IsString() actual_phoneme?: string;
}

export class GetPronunciationExercisesDto {
  @IsOptional() @IsString() exercise_type?: string;
  @IsOptional() @IsString() phonetics_knowledge_id?: string;
  @IsOptional() @IsString() context_id?: string;
  @IsOptional() @IsString() cefr_level?: string;
  @IsOptional() @IsString() difficulty_level?: string;
  @IsOptional() @IsString() lexical_item_id?: string;
  @IsOptional() @IsNumber() limit?: number;
  @IsOptional() @IsNumber() page?: number;
}
