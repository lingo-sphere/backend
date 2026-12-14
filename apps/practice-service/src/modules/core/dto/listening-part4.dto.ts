/**
 * @file listening-part4.dto.ts
 * =============================================================================
 * DTOs - LISTENING PART 4 (Short Talks)
 * =============================================================================
 */

import {
  IsArray,
  IsInt,
  ArrayMinSize,
  ArrayMaxSize,
  ArrayUnique,
  IsMongoId,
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
import { TalkType, Part4QuestionType, SpeakerGender } from '../enums/listening.enums';

// =============================================================================
// CREATE
// =============================================================================

/**
 * Question within a talk
 */
export class Part4QuestionDto {
  @IsNumber()
  question_index: number;

  @IsString()
  @IsNotEmpty()
  question_text: string;

  @IsOptional()
  @IsString()
  question_text_vi?: string;

  @IsEnum(Part4QuestionType)
  question_type: Part4QuestionType;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Part4OptionDto)
  options: Part4OptionDto[];

  @IsString()
  @IsIn(['A', 'B', 'C', 'D'])
  correct_answer: string;

  @IsOptional()
  @IsString()
  explanation?: string;

  @IsOptional()
  @IsString()
  explanation_vi?: string;
}

/**
 * Option within a question
 */
export class Part4OptionDto {
  @IsString()
  @IsIn(['A', 'B', 'C', 'D'])
  key: string;

  @IsString()
  @IsNotEmpty()
  text: string;

  @IsOptional()
  @IsString()
  text_vi?: string;

  @IsBoolean()
  is_correct: boolean;
}

/**
 * Create Talk DTO
 */
export class CreateTalkDto {
  @IsString()
  @IsNotEmpty()
  title: string;

  @IsOptional()
  @IsString()
  title_vi?: string;

  @IsEnum(TalkType)
  talk_type: TalkType;

  @IsString()
  @IsNotEmpty()
  transcript: string;

  @IsOptional()
  @IsString()
  transcript_vi?: string;

  @IsEnum(SpeakerGender)
  speaker_gender: SpeakerGender;

  @IsOptional()
  @IsString()
  speaker_name?: string;

  @IsOptional()
  @IsString()
  speaker_role?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Part4QuestionDto)
  questions: Part4QuestionDto[];

  @IsOptional()
  @IsString()
  audio_url?: string;

  @IsOptional()
  @IsNumber()
  audio_duration_seconds?: number;

  // Optional image for talks with graphics (ads, schedules, charts)
  @IsOptional()
  @IsString()
  image_url?: string;

  @IsOptional()
  @IsString()
  image_media_id?: string;

  // Context is REQUIRED for Part 4
  @IsString()
  @IsNotEmpty()
  context_id: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  context_path?: string[];

  @IsOptional()
  @IsEnum(['EASY', 'MEDIUM', 'HARD'])
  difficulty_level?: 'EASY' | 'MEDIUM' | 'HARD';

  @IsOptional()
  @IsString()
  cefr_level?: 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

  @IsOptional()
  @IsBoolean()
  allow_replay?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(1)
  replay_limit?: number;
}

/**
 * Response after creating talk
 */
export class TalkCreatedDto {
  id: string;
  title: string;
  talk_type: TalkType;
  audio_url?: string;
  duration_seconds?: number;
  question_count: number;
  context_id: string;
  status: string;
}

// =============================================================================
// SESSION
// =============================================================================

/**
 * Create Part 4 Session DTO
 */
export class CreatePart4SessionDto {
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ArrayUnique()
  @IsMongoId({ each: true })
  exercise_ids?: string[];

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(15)
  limit?: number = 10; // Default: 10 talks = 30 questions

  @IsOptional()
  @IsArray()
  @IsEnum(TalkType, { each: true })
  talk_types?: TalkType[];

  @IsOptional()
  @IsString()
  difficulty?: string;

  @IsOptional()
  @IsString()
  cefr_level?: string;

  @IsOptional()
  @IsString()
  context_id?: string;

  @IsOptional()
  @IsString()
  grammar_knowledge_id?: string;

  @IsOptional()
  @IsBoolean()
  random?: boolean = true;

  @IsOptional()
  @IsString()
  time_preset?: 'quick' | 'standard' | 'intensive' = 'standard';

  @IsOptional()
  @IsNumber()
  @Min(30)
  @Max(1800)
  custom_time_seconds?: number;
}

/**
 * Submit single answer DTO
 */
export class SubmitPart4AnswerDto {
  @IsString()
  @IsNotEmpty()
  session_id: string;

  @IsNumber()
  @Min(0)
  talk_index: number;

  @IsNumber()
  @Min(0)
  @Max(2)
  question_index: number;

  @IsString()
  @IsNotEmpty()
  answer: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  time_spent_seconds?: number;
}

/**
 * Submit Part 4 Session DTO
 */
export class SubmitPart4SessionDto {
  @IsOptional()
  @IsInt()
  @Min(0)
  expected_draft_revision?: number;

  @IsString()
  @IsNotEmpty()
  session_id: string;

  @IsOptional()
  @IsObject()
  answers?: Record<string, string>; // Format: "talkIdx_qIdx": "A"

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  skipped_indices?: string[]; // Format: "talkIdx_qIdx"

  @IsOptional()
  @IsNumber()
  @Min(0)
  total_time_seconds?: number;
}

/**
 * Replay talk DTO
 */
export class ReplayTalkDto {
  @IsString()
  @IsNotEmpty()
  session_id: string;

  @IsNumber()
  @Min(0)
  talk_index: number;
}

// =============================================================================
// RESPONSE
// =============================================================================

/**
 * Question within a talk (for client)
 */
export class Part4QuestionResponseDto {
  question_index: number;
  question_id: string;
  question_text: string;
  question_text_vi?: string;
  question_type: Part4QuestionType;
  options: Array<{
    key: string;
    text: string;
    text_vi?: string;
  }>;
  time_limit_seconds?: number;
}

/**
 * Talk for client (without answers)
 */
export class Part4TalkDto {
  image_media_id?: string;
  talk_index: number;
  talk_id: string;
  title: string;
  talk_type: TalkType;
  audio_url: string;
  duration_seconds: number;
  speaker_gender: SpeakerGender;
  speaker_name?: string;
  speaker_role?: string;
  image_url?: string;
  questions: Part4QuestionResponseDto[];
  replay_remaining: number;
}

/**
 * Part 4 Session Response
 */
export class Part4SessionResponseDto {
  session_id: string;
  user_id: string;
  part_number: 4;
  context_id?: string;
  total_talks: number;
  total_questions: number;
  talks: Part4TalkDto[];
  answers: Record<string, string>;
  status: string;
  started_at: Date;
  time_preset: string;
  time_preset_label: string;
  total_time_seconds: number;
  settings: {
    allow_replay: boolean;
    replay_limit: number;
  };
}

/**
 * Answer result
 */
export class Part4AnswerResultDto {
  success: boolean;
  talk_index: number;
  question_index: number;
  is_correct: boolean;
  correct_answer?: string;
  explanation?: string;
  explanation_vi?: string;
}

/**
 * Replay result
 */
export class Part4ReplayResultDto {
  success: boolean;
  audio_url: string;
  remaining_replays: number;
  message?: string;
}

/**
 * Question result detail
 */
export class Part4QuestionResultDto {
  talk_index: number;
  talk_id: string;
  question_index: number;
  question_text: string;
  question_type: Part4QuestionType;
  user_answer: string;
  correct_answer: string;
  is_correct: boolean;
  explanation?: string;
  explanation_vi?: string;
}

/**
 * Talk result summary
 */
export class Part4TalkResultDto {
  talk_index: number;
  talk_id: string;
  title: string;
  talk_type: TalkType;
  correct_count: number;
  total_count: number;
  score_percent: number;
}

/**
 * Part 4 Session Result
 */
export class Part4SessionResultDto {
  session_id: string;
  part_number: 4;
  total_talks: number;
  total_questions: number;
  correct_count: number;
  incorrect_count: number;
  skipped_count: number;
  score_percent: number;
  scaled_score?: number;
  total_time_seconds: number;
  status: string;
  completed_at: Date;
  question_type_breakdown?: Record<string, { total: number; correct: number; percent: number }>;
  talk_results: Part4TalkResultDto[];
  details: Part4QuestionResultDto[];
  transcript?: string;
}

// =============================================================================
// QUERY
// =============================================================================

/**
 * Query Talks
 */
export class QueryTalksDto {
  @IsOptional()
  @IsString()
  talk_type?: string;

  @IsOptional()
  @IsString()
  difficulty?: string;

  @IsOptional()
  @IsString()
  cefr_level?: string;

  @IsOptional()
  @IsString()
  context_id?: string;

  @IsOptional()
  @IsString()
  grammar_knowledge_id?: string;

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
