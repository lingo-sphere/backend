/**
 * @file reading.dto.ts
 * =============================================================================
 * DTO - READING PRACTICE
 * =============================================================================
 *
 * ENGLISH:
 *   DTOs for reading practice. Passage uses its own DTO, but questions
 *   use the unified PracticeItem format via practice-item.dto.ts.
 *
 * VIETNAMESE:
 *   DTOs cho bài tập đọc hiểu. Passage có DTO riêng, nhưng câu hỏi
 *   dùng format PracticeItem thống nhất.
 *
 * MIGRATION:
 *   - ReadingQuestion ĐÃ ĐƯỢC THAY THẾ bởi CreatePracticeItemDto
 *   - Câu hỏi được tạo qua reading-service với domain='READING'
 *
 * =============================================================================
 */

import { IsArray, IsDateString, IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';
import { Type } from 'class-transformer';
import { QuestionType } from '../../common/enums';

export class CreateReadingPassageDto {
  @IsNotEmpty({ message: 'Tiêu đề không được để trống' })
  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  title_vi?: string;

  @IsNotEmpty({ message: 'Nội dung không được để trống' })
  @IsString()
  content: string;

  @IsOptional()
  @IsString()
  content_summary?: string;

  @IsOptional()
  @IsString()
  source?: string;

  @IsOptional()
  @IsString()
  source_url?: string;

  @IsOptional()
  @IsString()
  author?: string;

  @IsOptional()
  @IsDateString()
  published_date?: string;

  @IsOptional()
  @IsString()
  context_id?: string;

  @IsOptional()
  @IsString()
  reading_type?: string;

  @IsOptional()
  passage_metadata?: Record<string, any>;

  @IsOptional()
  @IsString()
  difficulty_level?: string;

  @IsOptional()
  @IsString()
  cefr_level?: string;

  @IsOptional()
  @IsArray()
  tags?: string[];

  @IsOptional()
  @IsString()
  media_id?: string;

  @IsOptional()
  @IsString()
  media_type?: string;

  @IsOptional()
  @IsString()
  creator_id?: string;
}

export class UpdateReadingPassageDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  title_vi?: string;

  @IsOptional()
  @IsString()
  content?: string;

  @IsOptional()
  @IsString()
  content_summary?: string;

  @IsOptional()
  @IsString()
  difficulty_level?: string;

  @IsOptional()
  @IsString()
  cefr_level?: string;

  @IsOptional()
  @IsArray()
  tags?: string[];

  @IsOptional()
  @IsString()
  status?: string;
}

/**
 * Create Reading Question DTO
 * Uses PracticeItem format - domain is always 'READING'
 *
 * NOTE: This DTO is for backward compatibility.
 * Internally, the service converts this to PracticeItem format.
 */
export class CreateReadingQuestionDto {
  @IsNotEmpty()
  @IsString()
  passage_id: string;

  @IsNotEmpty()
  @IsNumber()
  question_number: number;

  @IsNotEmpty()
  @IsEnum(QuestionType)
  question_type: QuestionType;

  @IsNotEmpty()
  @IsString()
  exercise_type: string;

  @IsOptional()
  @IsNumber()
  line_start?: number;

  @IsOptional()
  @IsNumber()
  line_end?: number;

  @IsOptional()
  @IsNumber()
  paragraph_index?: number;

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

  @IsOptional()
  @IsArray()
  options?: Array<{ key: string; text: string; is_correct?: boolean }>;

  @IsNotEmpty()
  @IsString()
  correct_answer: string;

  @IsOptional()
  @IsString()
  explanation?: string;

  @IsOptional()
  @IsString()
  explanation_vi?: string;

  @IsOptional()
  @IsArray()
  alternative_answers?: string[];

  @IsOptional()
  @IsString()
  grammar_knowledge_id?: string;

  @IsOptional()
  @IsArray()
  vocabulary_ids?: string[];

  @IsOptional()
  @IsString()
  context_id?: string;

  @IsOptional()
  @IsString()
  difficulty_level?: string;

  @IsOptional()
  @IsString()
  cefr_level?: string;

  @IsOptional()
  @IsString()
  creator_id?: string;
}

export class SubmitReadingAttemptDto {
  @IsOptional() @IsNumber() expected_revision?: number;
  @IsNotEmpty()
  @IsString()
  passage_id: string;

  @IsOptional()
  @IsString()
  session_id?: string;

  @IsNotEmpty()
  @IsArray()
  answers: Array<{
    question_id: string;
    user_answer: string;
    time_spent_seconds: number;
  }>;
}

export class GetPassagesDto {
  @IsOptional()
  @IsString()
  context_id?: string;

  @IsOptional()
  @IsString()
  reading_type?: string;

  @IsOptional()
  @IsString()
  difficulty_level?: string;

  @IsOptional()
  @IsString()
  cefr_level?: string;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  limit?: number;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  page?: number;
}

// ============================================================================
// DTOs for Reading Result with Context & AI Explanation
// ============================================================================

/**
 * Context Info DTO - Thông tin context đầy đủ khi trả về
 */
export class ContextInfoDto {
  id: string;
  code: string;
  name_en: string;
  name_vi?: string;
  path_string?: string;
  cefr_level?: string;
}

/**
 * Skill Breakdown Item - Phân tích theo kỹ năng đọc
 */
export class SkillBreakdownItemDto {
  exercise_type: string;
  label_en: string;
  label_vi: string;
  correct: number;
  total: number;
  percent: number;
  status: 'excellent' | 'good' | 'needs_improvement';
}

/**
 * Wrong Answer Item - Câu trả lời sai
 */
export class WrongAnswerItemDto {
  question_number: number;
  question_text: string;
  exercise_type: string;
  user_answer: string;
  correct_answer: string;
  explanation?: string;
  explanation_vi?: string;
  // AI enhancement fields (populated async)
  why_wrong?: string;
  why_correct?: string;
  recommended_topic?: string;
  study_focus?: string;
  trap_identified?: string;
}

/**
 * AI Reading Explanation - Kết quả AI explanation
 */
export class AIReadingExplanationDto {
  summary?: string;
  overall_advice?: string;
  explanations?: WrongAnswerItemDto[];
}

/**
 * Reading Attempt Result DTO - Kết quả bài đọc (Enhanced)
 */
export class ReadingAttemptResultDto {
  // Basic stats
  attempt_id: string;
  score_percent: number;
  correct_count: number;
  total_questions: number;
  time_spent_seconds: number;

  // Passage info
  passage_id: string;
  passage_title: string;
  passage_title_vi?: string;
  reading_type?: string;
  cefr_level?: string;
  difficulty_level?: string;

  // Context info
  context?: ContextInfoDto;

  // Skill breakdown
  skill_breakdown: SkillBreakdownItemDto[];

  // Wrong answers
  wrong_answers: WrongAnswerItemDto[];
  wrong_count: number;

  // AI explanation status
  ai_explanation_status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | null;

  // Weakest area
  weakest_skill?: string;
  weakest_skill_vi?: string;

  // Profile update status
  profile_updated: boolean;
}

/**
 * Reading Skill Profile DTO - Profile kỹ năng đọc
 */
export class ReadingSkillProfileDto {
  // Overview
  total_attempts: number;
  total_questions: number;
  overall_accuracy: number;
  avg_score_percent: number;
  estimated_cefr: string;

  // Weekly trend
  weekly_accuracy: number[];
  weekly_trend: 'IMPROVING' | 'STABLE' | 'DECLINING';

  // By passage type
  by_passage_type: Record<string, {
    total: number;
    correct: number;
    accuracy: number;
  }>;

  // By CEFR level
  by_level: Record<string, {
    total: number;
    correct: number;
    accuracy: number;
  }>;

  // By reading skill
  by_skill: Record<string, {
    correct: number;
    total: number;
    accuracy: number;
  }>;

  // By context (NEW)
  by_context: Record<string, {
    context_name: string;
    context_name_vi?: string;
    context_code: string;
    total_passages: number;
    total_attempts: number;
    correct: number;
    accuracy: number;
    last_practiced_at?: Date;
    trend: 'IMPROVING' | 'STABLE' | 'DECLINING';
  }>;

  // Weaknesses
  weakest_skill?: string;
  weakest_skill_vi?: string;
  weakest_contexts: Array<{
    context_id: string;
    context_name: string;
    context_name_vi?: string;
    accuracy: number;
    total_attempts: number;
    recommended_action: string;
  }>;
}
