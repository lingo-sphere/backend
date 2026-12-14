/**
 * @file dictation.dto.ts
 * =============================================================================
 * DTOs - LISTENING DICTATION
 * =============================================================================
 */

import {
  IsArray,
  IsInt,
  IsMongoId,
  MaxLength,
  IsBoolean,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

// =============================================================================
// ENUMS
// =============================================================================

export enum DictationDifficulty {
  EASY = 'EASY',
  MEDIUM = 'MEDIUM',
  HARD = 'HARD',
}

export class CheckDictationBlankDto {
  @IsInt() @Min(0) segment_index: number;
  @IsInt() @Min(0) blank_index: number;
  @IsString() @MaxLength(3000) answer: string;
}

export enum DictationBlankType {
  WORD = 'WORD',
  PHRASE = 'PHRASE',
  SENTENCE = 'SENTENCE',
}

// =============================================================================
// CREATE / UPDATE
// =============================================================================

/**
 * Blank definition for creation
 */
export class BlankDefinitionDto {
  @IsNumber()
  blank_index: number;

  @IsNumber()
  global_index: number;

  @IsEnum(DictationBlankType)
  blank_type: DictationBlankType;

  @IsString()
  @IsNotEmpty()
  correct_answer: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  alternative_answers?: string[];

  @IsNumber()
  start_char: number;

  @IsNumber()
  end_char: number;

  @IsNumber()
  start_word: number;

  @IsNumber()
  end_word: number;

  @IsBoolean()
  is_key_word: boolean;

  @IsOptional()
  @IsString()
  lexical_item_id?: string;

  @IsOptional()
  @IsString()
  grammar_knowledge_id?: string;

  @IsNumber()
  @Min(1)
  @Max(3)
  difficulty_weight: number;
}

/**
 * Segment definition for creation
 */
export class SegmentDefinitionDto {
  @IsNumber()
  segment_index: number;

  @IsNumber()
  start_time: number;

  @IsNumber()
  end_time: number;

  @IsString()
  @IsNotEmpty()
  text: string;

  @IsOptional()
  @IsString()
  text_vi?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BlankDefinitionDto)
  blanks: BlankDefinitionDto[];
}

/**
 * Create Dictation Exercise DTO
 */
export class CreateDictationDto {
  @IsString()
  @IsNotEmpty()
  title: string;

  @IsOptional()
  @IsString()
  title_vi?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  description_vi?: string;

  /** Audio URL or Media ID */
  @IsOptional()
  @IsString()
  audio_url?: string;

  @IsOptional()
  @IsString()
  audio_media_id?: string;

  @IsNumber()
  duration_seconds: number;

  @IsOptional()
  @IsString()
  transcript?: string;

  @IsOptional()
  @IsString()
  transcript_vi?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SegmentDefinitionDto)
  segments: SegmentDefinitionDto[];

  @IsOptional()
  @IsString()
  context_id?: string;

  @IsOptional()
  @IsString()
  cefr_level?: 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

  @IsOptional()
  @IsString()
  difficulty_level?: 'EASY' | 'MEDIUM' | 'HARD';

  @IsOptional()
  @IsObject()
  difficulty_settings?: any;

  @IsOptional()
  @IsObject()
  settings?: any;
}

/**
 * Parse Audio DTO (for AI transcription)
 */
export class ParseAudioDto {
  @IsString()
  @IsNotEmpty()
  audio_url: string;

  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  context_id?: string;

  /** Target language for transcription */
  @IsOptional()
  @IsString()
  @IsIn(['en', 'vi', 'auto'])
  language?: string;

  /** Expected number of segments */
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(20)
  expected_segments?: number;

  /** Split by sentence or by time */
  @IsOptional()
  @IsString()
  @IsIn(['sentence', 'time', 'paragraph'])
  split_mode?: string;
}

// =============================================================================
// SESSION
// =============================================================================

/**
 * Create Dictation Session DTO
 */
export class CreateDictationSessionDto {
  @IsMongoId()
  @IsNotEmpty()
  exercise_id: string;

  @IsEnum(DictationDifficulty)
  difficulty: DictationDifficulty;

  /** Segment indices to practice (null = all) */
  @IsOptional()
  @IsArray()
  @IsNumber({}, { each: true })
  segment_indices?: number[];

  /** Playback speed (0.5, 0.75, 1.0, 1.25, 1.5) */
  @IsOptional()
  @IsNumber()
  @IsIn([0.5, 0.75, 1.0, 1.25, 1.5])
  playback_speed?: number;

  /** Enable hints */
  @IsOptional()
  @IsBoolean()
  enable_hints?: boolean;

  /** Custom time per segment (seconds) */
  @IsOptional()
  @IsNumber()
  @Min(30)
  @Max(300)
  time_per_segment?: number;
}

/**
 * Submit Segment Answer DTO
 */
export class SubmitSegmentAnswerDto {
  @IsNumber()
  @Min(0)
  segment_index: number;

  @IsArray()
  answers: Array<{
    blank_index: number;
    answer: string;
  }>;

  @IsOptional()
  @IsNumber()
  @Min(0)
  time_spent_seconds?: number;
}

/**
 * Replay Segment DTO
 */
export class ReplaySegmentDto {
  @IsNumber()
  @Min(0)
  segment_index: number;
}

/**
 * Use Hint DTO
 */
export class UseHintDto {
  @IsNumber()
  @Min(0)
  segment_index: number;

  @IsNumber()
  @Min(0)
  blank_index: number;
}

/**
 * Submit Dictation DTO
 */
export class FinalDictationAnswerDto {
  @IsInt() @Min(0) segment_index: number;
  @IsInt() @Min(0) blank_index: number;
  @IsString() @MaxLength(3000) answer: string;
}

export class SubmitDictationDto {
  @IsOptional()
  @IsInt()
  @Min(0)
  expected_draft_revision?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FinalDictationAnswerDto)
  final_answers?: FinalDictationAnswerDto[];

  @IsOptional()
  @IsNumber()
  @Min(0)
  total_time_seconds?: number;
}

// =============================================================================
// RESPONSE
// =============================================================================

/**
 * Blank preview for client
 */
export class BlankPreviewDto {
  blank_index: number;
  global_index: number;
  blank_type: DictationBlankType;
  /** Preview text with blank marker, e.g., "The quick [_____] fox" */
  preview_text: string;
  /** Show first letter if enabled */
  first_letter?: string;
  /** Show length if enabled */
  length?: number;
  /** Is hidden (for HARD mode) */
  is_hidden: boolean;
  /** Number of hints available */
  hints_available: number;
}

/**
 * Segment response for client
 */
export class SegmentResponseDto {
  segment_index: number;
  dictation_id: string;
  start_time: number;
  end_time: number;
  duration_seconds: number;
  /** Audio URL for this segment */
  audio_url: string;
  /** Playable text (optional, for preview) */
  preview_text: string;
  blanks: BlankPreviewDto[];
  time_limit_seconds: number | null;
  replay_remaining: number | null;
  /** Is this segment completed */
  is_completed: boolean;
  /** Current score for this segment */
  segment_score?: number;
}

/**
 * Dictation Session Response
 */
export class DictationSessionResponseDto {
  session_id: string;
  attempt_id: string;
  dictation_id: string;
  title: string;
  difficulty: DictationDifficulty;
  total_segments: number;
  completed_segments: number;
  total_blanks: number;
  audio_url: string;
  /** Playback speed */
  playback_speed: number;
  current_segment: SegmentResponseDto;
  /** All segments info (for navigation) */
  segments_summary: Array<{
    segment_index: number;
    is_completed: boolean;
    score?: number;
  }>;
  status: string;
  started_at: Date;
  settings: {
    untimed?: boolean;
    unlimited_replay?: boolean;
    enable_hints: boolean;
    allow_replay: boolean;
  };
}

/**
 * Answer result
 */
export class BlankAnswerResultDto {
  blank_index: number;
  user_answer: string;
  correct_answer: string;
  is_correct: boolean;
  /** Levenshtein distance (0 = exact, higher = more errors) */
  edit_distance?: number;
  /** Partial score (0.0 - 1.0) */
  partial_score?: number;
}

/**
 * Segment result
 */
export class SegmentResultDto {
  segment_index: number;
  text: string;
  total_blanks: number;
  correct_count: number;
  incorrect_count: number;
  score_percent: number;
  time_spent_seconds: number;
  answers: BlankAnswerResultDto[];
  /** Full transcript for this segment (shown after completion) */
  full_transcript?: string;
}

/**
 * Dictation Session Result
 */
export class DictationResultDto {
  session_id: string;
  dictation_id: string;
  title: string;
  difficulty: DictationDifficulty;
  total_segments: number;
  total_blanks: number;
  correct_count: number;
  incorrect_count: number;
  skipped_count: number;
  score_percent: number;
  weighted_score?: number;
  total_time_seconds: number;
  total_hints_used: number;
  status: string;
  completed_at: Date;
  /** Full transcript (shown after completion) */
  full_transcript?: string;
  segment_results: SegmentResultDto[];
  /** Per-word breakdown */
  word_accuracy?: {
    correct: number;
    incorrect: number;
    accuracy_percent: number;
  };
}

// =============================================================================
// QUERY
// =============================================================================

/**
 * Query Dictation Exercises
 */
export class QueryDictationsDto {
  @IsOptional()
  @IsString()
  context_id?: string;

  @IsOptional()
  @IsString()
  grammar_knowledge_id?: string;

  @IsOptional()
  @IsString()
  cefr_level?: string;

  @IsOptional()
  @IsString()
  difficulty_level?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(300)
  min_duration_seconds?: number;

  @IsOptional()
  @IsNumber()
  @Max(600)
  max_duration_seconds?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 10;
}

/**
 * Get Segment Preview DTO
 */
export class GetSegmentPreviewDto {
  @IsEnum(DictationDifficulty)
  difficulty: DictationDifficulty;

  @IsOptional()
  @IsNumber()
  @Min(0)
  playback_position?: number;
}
