/**
 * @file listening-part3.dto.ts
 * =============================================================================
 * DTOs - LISTENING PART 3 (Short Conversations)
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
import { ConversationType, Part3QuestionType, SpeakerGender } from '../enums/listening.enums';

// =============================================================================
// CREATE
// =============================================================================

/**
 * Question within a conversation
 */
export class Part3QuestionDto {
  @IsNumber()
  question_index: number;

  @IsString()
  @IsNotEmpty()
  question_text: string;

  @IsOptional()
  @IsString()
  question_text_vi?: string;

  @IsEnum(Part3QuestionType)
  question_type: Part3QuestionType;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Part3OptionDto)
  options: Part3OptionDto[];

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
export class Part3OptionDto {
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
 * Segment of the conversation with timestamp
 */
export class ConversationSegmentDto {
  @IsEnum(SpeakerGender)
  speaker: SpeakerGender;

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
}

/**
 * Create Conversation DTO
 */
export class CreateConversationDto {
  @IsString()
  @IsNotEmpty()
  title: string;

  @IsOptional()
  @IsString()
  title_vi?: string;

  @IsEnum(ConversationType)
  conversation_type: ConversationType;

  @IsString()
  @IsNotEmpty()
  transcript: string;

  @IsOptional()
  @IsString()
  transcript_vi?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ConversationSegmentDto)
  segments?: ConversationSegmentDto[];

  @IsEnum(SpeakerGender)
  speaker_1: SpeakerGender;

  @IsOptional()
  @IsString()
  speaker_1_name?: string;

  @IsEnum(SpeakerGender)
  speaker_2: SpeakerGender;

  @IsOptional()
  @IsString()
  speaker_2_name?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Part3QuestionDto)
  questions: Part3QuestionDto[];

  @IsOptional()
  @IsString()
  audio_url?: string;

  @IsOptional()
  @IsNumber()
  audio_duration_seconds?: number;

  @IsOptional()
  @IsString()
  image_url?: string;

  @IsOptional()
  @IsString()
  image_media_id?: string;

  // Context is REQUIRED for Part 3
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
 * Response after creating conversation
 */
export class ConversationCreatedDto {
  id: string;
  title: string;
  conversation_type: ConversationType;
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
 * Create Part 3 Session DTO
 */
export class CreatePart3SessionDto {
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
  @Max(20)
  limit?: number = 13; // Default: 13 conversations = 39 questions

  @IsOptional()
  @IsArray()
  @IsEnum(ConversationType, { each: true })
  conversation_types?: ConversationType[];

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
  @Max(1200)
  custom_time_seconds?: number;
}

/**
 * Submit single answer DTO
 */
export class SubmitPart3AnswerDto {
  @IsString()
  @IsNotEmpty()
  session_id: string;

  @IsNumber()
  @Min(0)
  conversation_index: number;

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
 * Submit Part 3 Session DTO
 */
export class SubmitPart3SessionDto {
  @IsOptional()
  @IsInt()
  @Min(0)
  expected_draft_revision?: number;

  @IsString()
  @IsNotEmpty()
  session_id: string;

  @IsOptional()
  @IsObject()
  answers?: Record<string, string>; // Format: "convIdx_qIdx": "A"

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  skipped_indices?: string[]; // Format: "convIdx_qIdx"

  @IsOptional()
  @IsNumber()
  @Min(0)
  total_time_seconds?: number;
}

/**
 * Replay conversation DTO
 */
export class ReplayConversationDto {
  @IsString()
  @IsNotEmpty()
  session_id: string;

  @IsNumber()
  @Min(0)
  conversation_index: number;
}

// =============================================================================
// RESPONSE
// =============================================================================

/**
 * Question within a conversation (for client)
 */
export class Part3QuestionResponseDto {
  question_index: number;
  question_id: string;
  question_text: string;
  question_text_vi?: string;
  question_type: Part3QuestionType;
  options: Array<{
    key: string;
    text: string;
    text_vi?: string;
  }>;
  time_limit_seconds?: number;
}

/**
 * Conversation for client (without answers)
 */
export class Part3ConversationDto {
  image_media_id?: string;
  conversation_index: number;
  conversation_id: string;
  title: string;
  conversation_type: ConversationType;
  audio_url: string;
  duration_seconds: number;
  speaker_1: SpeakerGender;
  speaker_2: SpeakerGender;
  speaker_1_name?: string;
  speaker_2_name?: string;
  image_url?: string;
  questions: Part3QuestionResponseDto[];
  replay_remaining: number;
}

/**
 * Part 3 Session Response
 */
export class Part3SessionResponseDto {
  session_id: string;
  user_id: string;
  part_number: 3;
  context_id?: string;
  total_conversations: number;
  total_questions: number;
  conversations: Part3ConversationDto[];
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
export class Part3AnswerResultDto {
  success: boolean;
  conversation_index: number;
  question_index: number;
  is_correct: boolean;
  correct_answer?: string;
  explanation?: string;
  explanation_vi?: string;
}

/**
 * Replay result
 */
export class ReplayResultDto {
  success: boolean;
  audio_url: string;
  remaining_replays: number;
  message?: string;
}

/**
 * Question result detail
 */
export class Part3QuestionResultDto {
  conversation_index: number;
  conversation_id: string;
  question_index: number;
  question_text: string;
  question_type: Part3QuestionType;
  user_answer: string;
  correct_answer: string;
  is_correct: boolean;
  explanation?: string;
  explanation_vi?: string;
  transcript_segment?: string;
}

/**
 * Conversation result summary
 */
export class Part3ConversationResultDto {
  conversation_index: number;
  conversation_id: string;
  title: string;
  correct_count: number;
  total_count: number;
  score_percent: number;
}

/**
 * Part 3 Session Result
 */
export class Part3SessionResultDto {
  session_id: string;
  part_number: 3;
  total_conversations: number;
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
  conversation_results: Part3ConversationResultDto[];
  details: Part3QuestionResultDto[];
  transcript?: string;
}

// =============================================================================
// QUERY
// =============================================================================

/**
 * Query Conversations
 */
export class QueryConversationsDto {
  @IsOptional()
  @IsEnum(ConversationType)
  conversation_type?: ConversationType;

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
