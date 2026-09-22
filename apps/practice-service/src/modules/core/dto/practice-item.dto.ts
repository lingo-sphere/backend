/**
 * @file practice-item.dto.ts
 * =============================================================================
 * DTO - PRACTICE ITEM
 * =============================================================================
 *
 * ENGLISH:
 *   DTOs for PracticeItem (unified question for Grammar, Vocabulary, Reading, Listening).
 *   Replaces DTOs for PracticeQuestion and ReadingQuestion.
 *
 * VIETNAMESE:
 *   DTOs cho PracticeItem (câu hỏi thống nhất cho Grammar, Vocabulary, Reading, Listening).
 *   Thay thế DTOs cho PracticeQuestion và ReadingQuestion.
 *
 * =============================================================================
 */

import {
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { QuestionType } from '../../common/enums';

export class PracticeOptionDto {
  @IsNotEmpty()
  @IsString()
  key: string;

  @IsNotEmpty()
  @IsString()
  text: string;

  @IsOptional()
  is_correct?: boolean;
}

export class MatchingPairDto {
  @IsNotEmpty()
  @IsString()
  left: string;

  @IsNotEmpty()
  @IsString()
  right: string;
}

export class QuestionDataDto {
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PracticeOptionDto)
  options?: PracticeOptionDto[];

  @IsOptional()
  @IsString()
  correct_answer?: string;

  @IsOptional()
  @IsArray()
  alternative_answers?: string[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MatchingPairDto)
  matching_pairs?: MatchingPairDto[];

  @IsOptional()
  @IsArray()
  ordering_items?: string[];

  @IsOptional()
  @IsArray()
  correct_order?: number[];

  @IsOptional()
  @IsString()
  explanation?: string;

  @IsOptional()
  @IsString()
  explanation_vi?: string;
}

/**
 * Create PracticeItem DTO
 * Dùng cho cả Grammar, Vocabulary, Reading, Listening
 */
export class CreatePracticeItemDto {
  // ==========================================================================
  // Classification / Phân loại
  // ==========================================================================
  @IsNotEmpty()
  @IsString()
  domain: string;  // GRAMMAR, VOCABULARY, READING, LISTENING

  @IsNotEmpty()
  @IsEnum(QuestionType)
  question_type: QuestionType;  // MULTIPLE_CHOICE, FILL_BLANK...

  @IsNotEmpty()
  @IsString()
  exercise_type: string;  // TENSES, MAIN_IDEA, etc.

  // ==========================================================================
  // Content / Nội dung
  // ==========================================================================
  @IsNotEmpty()
  @IsString()
  question_text_en: string;

  @IsOptional()
  @IsString()
  question_text_vi?: string;

  @IsOptional()
  @IsString()
  instruction_en?: string;

  @IsOptional()
  @IsString()
  instruction_vi?: string;

  // ==========================================================================
  // Question Data / Dữ liệu câu hỏi
  // ==========================================================================
  @IsOptional()
  @ValidateNested()
  @Type(() => QuestionDataDto)
  question_data?: QuestionDataDto;

  // ==========================================================================
  // References / Liên kết
  // ==========================================================================
  @IsOptional()
  @IsString()
  context_id?: string;

  @IsOptional()
  @IsString()
  grammar_knowledge_id?: string;

  @IsOptional()
  @IsArray()
  vocabulary_ids?: string[];

  // ==========================================================================
  // Reading-specific / Đặc thù Reading
  // ==========================================================================
  @IsOptional()
  @IsString()
  passage_id?: string;  // Link đến ReadingPassage

  @IsOptional()
  @IsNumber()
  question_number?: number;

  @IsOptional()
  @IsNumber()
  line_start?: number;

  @IsOptional()
  @IsNumber()
  line_end?: number;

  @IsOptional()
  @IsNumber()
  paragraph_index?: number;

  // ==========================================================================
  // Listening-specific / Đặc thù Listening
  // ==========================================================================
  @IsOptional()
  @IsString()
  listening_exercise_id?: string;  // Link đến ListeningExercise

  // ==========================================================================
  // Difficulty & Level / Độ khó & Cấp độ
  // ==========================================================================
  @IsOptional()
  @IsString()
  difficulty_level?: string;  // EASY, MEDIUM, HARD

  @IsOptional()
  @IsString()
  cefr_level?: string;  // A1, A2, B1, B2, C1, C2

  // ==========================================================================
  // Media / Media
  // ==========================================================================
  @IsOptional()
  @IsString()
  media_id?: string;

  @IsOptional()
  @IsString()
  media_type?: string;

  // ==========================================================================
  // Metadata
  // ==========================================================================
  @IsOptional()
  @IsString()
  creator_id?: string;
}

/**
 * Update PracticeItem DTO
 */
export class UpdatePracticeItemDto {
  @IsOptional()
  @IsString()
  question_text_en?: string;

  @IsOptional()
  @IsString()
  question_text_vi?: string;

  @IsOptional()
  @IsString()
  instruction_en?: string;

  @IsOptional()
  @IsString()
  instruction_vi?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => QuestionDataDto)
  question_data?: QuestionDataDto;

  @IsOptional()
  @IsString()
  difficulty_level?: string;

  @IsOptional()
  @IsString()
  cefr_level?: string;

  @IsOptional()
  @IsString()
  status?: string;
}

/**
 * Query PracticeItem DTO
 */
export class QueryPracticeItemDto {
  @IsOptional()
  @IsString()
  domain?: string;

  @IsOptional()
  @IsString()
  question_type?: string;

  @IsOptional()
  @IsString()
  exercise_type?: string;

  @IsOptional()
  @IsString()
  context_id?: string;

  @IsOptional()
  @IsString()
  grammar_knowledge_id?: string;

  @IsOptional()
  @IsString()
  passage_id?: string;

  @IsOptional()
  @IsString()
  cefr_level?: string;

  @IsOptional()
  @IsString()
  difficulty_level?: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  limit?: number;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  page?: number;
}
