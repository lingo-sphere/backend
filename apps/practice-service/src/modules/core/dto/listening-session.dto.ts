/**
 * @file listening-session.dto.ts
 * @description DTO cho Listening Practice Session
 */

import { IsArray, IsBoolean, IsEnum, IsNotEmpty, IsNumber, IsObject, IsOptional, IsString, Min, Max } from 'class-validator';
import { Transform } from 'class-transformer';

// ============================================================================
// ENUMS
// ============================================================================

export enum ListeningExerciseType {
  PART1 = 'PART1',
  PART2 = 'PART2',
  PART3 = 'PART3',
  PART4 = 'PART4',
  VIDEO_DICTATION = 'VIDEO_DICTATION',
  DICTATION = 'DICTATION',
}

export enum SessionAnswerMode {
  SINGLE = 'SINGLE',    // Trả lời từng câu, submit ngay
  BATCH = 'BATCH',      // Trả lời nhiều câu rồi submit
}

// ============================================================================
// TIME PRESETS
// ============================================================================

export enum TimePreset {
  QUICK = 'quick',        // 60s (10s/câu) - Luyện phản xạ nhanh
  STANDARD = 'standard',  // 120s (20s/câu) - Theo chuẩn TOEIC
  INTENSIVE = 'intensive', // 180s (30s/câu) - Luyện kỹ, phân tích sâu
}

export const TIME_PRESET_CONFIG = {
  [TimePreset.QUICK]: {
    label: 'Luyện nhanh',
    label_en: 'Quick Practice',
    description: '10 giây/câu - Luyện phản xạ, tăng tốc độ',
    description_en: '10 sec/question - Train fast reflexes',
    seconds: 60, // 60s cho 6 câu = 10s/câu
  },
  [TimePreset.STANDARD]: {
    label: 'Chuẩn TOEIC',
    label_en: 'Standard TOEIC',
    description: '20 giây/câu - Theo format thi thực tế',
    description_en: '20 sec/question - Real exam format',
    seconds: 120, // 120s cho 6 câu = 20s/câu
  },
  [TimePreset.INTENSIVE]: {
    label: 'Luyện kỹ',
    label_en: 'Deep Practice',
    description: '30 giây/câu - Phân tích kỹ, hiểu sâu',
    description_en: '30 sec/question - Deep analysis',
    seconds: 180, // 180s cho 6 câu = 30s/câu
  },
} as const;

// ============================================================================
// CREATE SESSION
// ============================================================================

export class CreateListeningSessionDto {
  @IsOptional()
  @IsString()
  user_id?: string;

  @IsOptional()
  @IsEnum(ListeningExerciseType)
  exercise_type?: ListeningExerciseType;

  @IsOptional()
  @IsString()
  context_id?: string;

  @IsOptional()
  @IsString()
  cefr_level?: string;

  @IsOptional()
  @IsEnum(['EASY', 'MEDIUM', 'HARD'])
  difficulty?: 'EASY' | 'MEDIUM' | 'HARD';

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(20)
  @Transform(({ value }) => parseInt(value, 10))
  limit?: number = 6;  // Default 6 câu như Part 1 TOEIC

  @IsOptional()
  @IsBoolean()
  @Transform(({ value }) => value === 'true' || value === true || value === 1 || value === '1')
  random?: boolean = true;

  // Time preset: quick | standard | intensive
  @IsOptional()
  @IsEnum(TimePreset)
  time_preset?: TimePreset = TimePreset.STANDARD;

  // Custom time override (seconds for whole session)
  @IsOptional()
  @IsNumber()
  @Min(30)
  @Max(600)
  @Transform(({ value }) => parseInt(value, 10))
  custom_time_seconds?: number;
}

// ============================================================================
// SUBMIT ANSWER
// ============================================================================

export class SubmitListeningAnswerDto {
  @IsNotEmpty()
  @IsString()
  session_id: string;

  @IsNumber()
  @Min(0)
  @Transform(({ value }) => parseInt(value, 10))
  question_index: number;

  @IsNotEmpty()
  @IsString()
  answer: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Transform(({ value }) => parseInt(value, 10))
  time_spent_seconds?: number;
}

// ============================================================================
// SUBMIT SESSION (FINAL)
// ============================================================================

export class SubmitListeningSessionDto {
  @IsNotEmpty()
  @IsString()
  session_id: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Transform(({ value }) => parseInt(value, 10))
  total_time_seconds?: number;

  @IsOptional()
  @IsArray()
  @IsNumber({}, { each: true })
  skipped_indices?: number[];

  @IsOptional()
  @IsObject()
  answers?: Record<string, string>;
}

// ============================================================================
// RESPONSE DTOs
// ============================================================================

export class ListeningSessionExerciseDto {
  exercise_id: string;
  practice_item_id: string;
  question_text: string;
  question_text_vi?: string;
  image_url?: string;
  audio_url?: string;
  options?: Array<{
    key: string;
    text: string;
  }>;
  explanation?: string;
  explanation_vi?: string;
}

export class ListeningSessionResponseDto {
  session_id: string;
  user_id: string;
  domain: string;
  exercise_type: string;
  context_id?: string;
  current_index: number;
  total_questions: number;
  exercises: ListeningSessionExerciseDto[];
  answers: Record<string, string>;  // { "0": "A", "1": "B" }
  status: string;
  started_at: Date;
  // Time info
  time_preset: TimePreset;
  time_preset_label: string;
  time_preset_description: string;
  total_time_seconds: number;
  time_per_question_seconds: number;
}

export class ListeningSessionResultDto {
  session_id: string;
  total_questions: number;
  correct_count: number;
  incorrect_count: number;
  skipped_count: number;
  score_percent: number;
  total_time_seconds: number;
  status: string;
  completed_at: Date;
  details: Array<{
    question_index: number;
    user_answer: string;
    correct_answer: string;
    is_correct: boolean;
    explanation?: string;
  }>;
}

// ============================================================================
// HISTORY QUERY
// ============================================================================

export class QueryListeningSessionsDto {
  @IsOptional()
  @IsString()
  user_id?: string;

  @IsOptional()
  @IsString()
  context_id?: string;

  @IsOptional()
  @IsEnum(ListeningExerciseType)
  exercise_type?: ListeningExerciseType;

  @IsOptional()
  @IsNumber()
  @Transform(({ value }) => parseInt(value, 10))
  limit?: number = 10;

  @IsOptional()
  @IsNumber()
  @Transform(({ value }) => parseInt(value, 10))
  page?: number = 1;
}
