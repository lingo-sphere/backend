/**
 * @file listening-part1.dto.ts
 * =============================================================================
 * DTOs - LISTENING PART 1 (Picture Description)
 * =============================================================================
 */

import {
  IsArray,
  IsInt,
  IsBoolean,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsMongoId,
  ArrayMinSize,
  ArrayMaxSize,
  ArrayUnique,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { Part1PictureType } from '../enums/listening.enums';

// =============================================================================
// CREATE
// =============================================================================

/**
 * Option for Part 1 picture description
 */
export class Part1OptionDto {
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
 * Create Part 1 Picture Description DTO
 */
export class CreatePart1Dto {
  @IsOptional()
  @IsMongoId()
  audio_media_id?: string;

  @IsString()
  @IsNotEmpty()
  title: string;

  @IsOptional()
  @IsString()
  title_vi?: string;

  @IsString()
  @IsNotEmpty()
  transcript: string;

  @IsOptional()
  @IsString()
  transcript_vi?: string;

  @IsEnum(Part1PictureType)
  picture_type: Part1PictureType;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Part1OptionDto)
  options: Part1OptionDto[];

  @IsString()
  @IsIn(['A', 'B', 'C', 'D'])
  correct_answer: string;

  @IsOptional()
  @IsString()
  explanation?: string;

  @IsOptional()
  @IsString()
  explanation_vi?: string;

  @IsOptional()
  @IsEnum(['EASY', 'MEDIUM', 'HARD'])
  difficulty_level?: 'EASY' | 'MEDIUM' | 'HARD';

  @IsOptional()
  @IsString()
  cefr_level?: 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

  @IsOptional()
  @IsString()
  context_id?: string;

  @IsOptional()
  @IsString()
  image_url?: string;

  @IsOptional()
  @IsString()
  image_media_id?: string;

  @IsOptional()
  @IsString()
  audio_url?: string;

  @IsOptional()
  @IsBoolean()
  allow_replay?: boolean;
}

/**
 * Response after creating Part 1 question
 */
export class Part1CreatedDto {
  id: string;
  title: string;
  image_url?: string;
  audio_url?: string;
  duration_seconds: number;
  correct_answer: string;
  status: string;
}

// =============================================================================
// SESSION
// =============================================================================

/**
 * Create Part 1 Session DTO
 */
export class CreatePart1SessionDto {
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ArrayUnique()
  @IsMongoId({ each: true })
  exercise_ids?: string[];

  @IsOptional()
  @IsEnum(Part1PictureType)
  picture_type?: Part1PictureType;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(20)
  limit?: number = 6; // Default: 6 pictures (full TOEIC Part 1)

  @IsOptional()
  @IsString()
  difficulty?: 'EASY' | 'MEDIUM' | 'HARD';

  @IsOptional()
  @IsString()
  cefr_level?: 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

  @IsOptional()
  @IsString()
  context_id?: string;

  @IsOptional()
  @IsBoolean()
  random?: boolean = true;

  @IsOptional()
  @IsString()
  time_preset?: 'quick' | 'standard' | 'intensive' = 'standard';

  @IsOptional()
  @IsNumber()
  @Min(30)
  @Max(300)
  custom_time_seconds?: number;
}

/**
 * Submit single answer DTO
 */
export class SubmitPart1AnswerDto {
  @IsString()
  @IsNotEmpty()
  session_id: string;

  @IsNumber()
  @Min(0)
  question_index: number;

  @IsString()
  @IsIn(['A', 'B', 'C', 'D'])
  answer: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  time_spent_seconds?: number;
}

/**
 * Submit Part 1 Session DTO
 */
export class SubmitPart1SessionDto {
  @IsOptional()
  @IsInt()
  @Min(0)
  expected_draft_revision?: number;

  @IsString()
  @IsNotEmpty()
  session_id: string;

  @IsOptional()
  @IsObject()
  answers?: Record<string, string>;

  @IsOptional()
  @IsArray()
  @IsNumber({}, { each: true })
  skipped_indices?: number[];

  @IsOptional()
  @IsNumber()
  @Min(0)
  total_time_seconds?: number;
}

// =============================================================================
// RESPONSE
// =============================================================================

/**
 * Part 1 Question for client (without correct answer)
 */
export class Part1QuestionDto {
  audio_media_id?: string;
  image_media_id?: string;
  question_index: number;
  question_id: string;
  image_url: string;
  audio_url: string;
  audio_duration_seconds: number;
  transcript: string;
  picture_type: Part1PictureType;
  options: Array<{
    key: string;
    text: string;
    text_vi?: string;
  }>;
  time_limit_seconds?: number;
}

/**
 * Part 1 Session Response
 */
export class Part1SessionResponseDto {
  session_id: string;
  user_id: string;
  part_number: 1;
  context_id?: string;
  total_questions: number;
  questions: Part1QuestionDto[];
  answers: Record<string, string>;
  status: string;
  started_at: Date;
  time_preset: string;
  time_preset_label: string;
  total_time_seconds: number;
  time_per_question_seconds: number;
  settings: {
    allow_replay: boolean;
    replay_limit: number;
  };
}

/**
 * Answer result
 */
export class Part1AnswerResultDto {
  success: boolean;
  question_index: number;
  is_correct: boolean;
  correct_answer?: string;
  explanation?: string;
  explanation_vi?: string;
}

/**
 * Question result detail
 */
export class Part1QuestionResultDto {
  question_index: number;
  question_id: string;
  image_url: string;
  transcript: string;
  user_answer: string;
  correct_answer: string;
  is_correct: boolean;
  explanation?: string;
  explanation_vi?: string;
}

/**
 * Part 1 Session Result
 */
export class Part1SessionResultDto {
  session_id: string;
  part_number: 1;
  total_questions: number;
  correct_count: number;
  incorrect_count: number;
  skipped_count: number;
  score_percent: number;
  scaled_score?: number;
  total_time_seconds: number;
  status: string;
  completed_at: Date;
  details: Part1QuestionResultDto[];
}

// =============================================================================
// QUERY
// =============================================================================

/**
 * Query Part 1 Questions
 */
export class QueryPart1Dto {
  @IsOptional()
  @IsEnum(Part1PictureType)
  picture_type?: Part1PictureType;

  @IsOptional()
  @IsString()
  difficulty?: 'EASY' | 'MEDIUM' | 'HARD';

  @IsOptional()
  @IsString()
  cefr_level?: 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

  @IsOptional()
  @IsString()
  context_id?: string;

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

// =============================================================================
// ALIAS EXPORTS (Backward Compatibility)
// =============================================================================

/** @deprecated Use CreatePart1Dto instead */
export { CreatePart1Dto as CreateListeningPart1Dto };
