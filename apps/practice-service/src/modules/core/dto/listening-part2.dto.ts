/**
 * @file listening-part2.dto.ts
 * =============================================================================
 * DTOs - LISTENING PART 2 (Question-Response)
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
import { Part2QuestionType, Part2AudioMode } from '../enums/listening.enums';

// =============================================================================
// CREATE
// =============================================================================

/**
 * Option for Part 2 question
 */
export class Part2OptionDto {
  @IsString()
  @IsIn(['A', 'B', 'C'])
  key: string;

  @IsString()
  @IsNotEmpty()
  text: string;

  @IsOptional()
  @IsString()
  text_vi?: string;

  @IsOptional()
  @IsString()
  audio_url?: string;

  @IsBoolean()
  is_correct: boolean;
}

/**
 * Distractor info for wrong answers
 */
export class DistractorDto {
  @IsString()
  @IsIn(['B', 'C'])
  option_key: string;

  @IsString()
  @IsNotEmpty()
  type: string;

  @IsString()
  @IsNotEmpty()
  reason: string;

  @IsOptional()
  @IsString()
  reason_vi?: string;
}

/**
 * Create Part 2 Question-Response DTO
 */
export class CreateQuestionResponseDto {
  @IsString()
  @IsNotEmpty()
  title: string;

  @IsOptional()
  @IsString()
  title_vi?: string;

  @IsEnum(Part2QuestionType)
  question_type: Part2QuestionType;

  @IsString()
  @IsNotEmpty()
  transcript: string;

  @IsOptional()
  @IsString()
  transcript_vi?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Part2OptionDto)
  options: Part2OptionDto[];

  @IsString()
  @IsIn(['A', 'B', 'C'])
  correct_answer: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DistractorDto)
  distractors?: DistractorDto[];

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
  grammar_knowledge_id?: string;

  @IsOptional()
  @IsEnum(Part2AudioMode)
  audio_mode?: Part2AudioMode;

  @IsOptional()
  @IsBoolean()
  allow_replay?: boolean;
}

/**
 * Response after creating Part 2 question
 */
export class QuestionResponseCreatedDto {
  id: string;
  title: string;
  audio_url: string;
  audio_duration_seconds: number;
  question_type: Part2QuestionType;
  correct_answer: string;
  status: string;
}

// =============================================================================
// SESSION
// =============================================================================

/**
 * Create Part 2 Session DTO
 */
export class CreatePart2SessionDto {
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
  @Max(50)
  limit?: number = 25;

  @IsOptional()
  @IsArray()
  @IsEnum(Part2QuestionType, { each: true })
  question_types?: Part2QuestionType[];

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
  @Max(600)
  custom_time_seconds?: number;
}

/**
 * Submit single answer DTO
 */
export class SubmitPart2AnswerDto {
  @IsString()
  @IsNotEmpty()
  session_id: string;

  @IsNumber()
  @Min(0)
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
 * Submit Part 2 Session DTO
 */
export class SubmitPart2SessionDto {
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
 * Part 2 Question for client (without correct answer)
 */
export class Part2QuestionDto {
  question_index: number;
  question_id: string;
  audio_url: string;
  audio_duration_seconds: number;
  transcript: string;
  question_type: Part2QuestionType;
  options: Array<{
    key: string;
    text: string;
    text_vi?: string;
  }>;
  time_limit_seconds?: number;
}

/**
 * Part 2 Session Response
 */
export class Part2SessionResponseDto {
  session_id: string;
  user_id: string;
  part_number: 2;
  context_id?: string;
  total_questions: number;
  questions: Part2QuestionDto[];
  answers: Record<string, string>;
  status: string;
  started_at: Date;
  time_preset: string;
  time_preset_label: string;
  total_time_seconds: number;
  time_per_question_seconds: number;
  settings: {
    allow_replay: boolean;
    auto_advance: boolean;
  };
}

/**
 * Answer result
 */
export class Part2AnswerResultDto {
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
export class Part2QuestionResultDto {
  question_index: number;
  question_id: string;
  question_text: string;
  user_answer: string;
  correct_answer: string;
  is_correct: boolean;
  question_type: Part2QuestionType;
  explanation?: string;
  explanation_vi?: string;
  distractor_reason?: string;
}

/**
 * Part 2 Session Result
 */
export class Part2SessionResultDto {
  session_id: string;
  part_number: 2;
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
  details: Part2QuestionResultDto[];
}

// =============================================================================
// QUERY
// =============================================================================

/**
 * Query Part 2 Questions
 */
export class QueryQuestionResponsesDto {
  @IsOptional()
  @IsString()
  question_type?: string;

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
