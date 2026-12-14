import { IsString, IsOptional, IsNumber, IsArray, IsObject, IsInt, Matches, Min, Max } from 'class-validator';
import { TargetVocabularyRef } from '../schemas/practice-item.schema';

export class GetGrammarTopicsQueryDto {
  @IsOptional()
  @IsString()
  level?: string;
}

export class CreateGrammarSessionDto {
  @IsOptional() @Matches(/^[a-zA-Z0-9_-]{8,100}$/) session_key?: string;
  @IsOptional()
  @IsString()
  grammar_knowledge_id?: string;

  @IsOptional()
  @IsString()
  context_id?: string;

  @IsOptional()
  @IsString()
  cefr_level?: string;

  @IsOptional()
  @IsInt()
  @Min(4)
  @Max(30)
  question_count?: number;
}

export class SubmitGrammarAnswerDto {
  @IsString()
  session_id: string;

  @IsInt() @Min(0)
  question_index: number;

  @IsString()
  answer: string;
}

export class SubmitGrammarSessionDto {
  @IsString()
  session_id: string;

  @IsOptional()
  @IsObject()
  answers?: Record<string, string>;

  @IsOptional()
  @IsInt() @Min(0) @Max(604800)
  total_time_seconds?: number;

  @IsOptional()
  @IsArray()
  skipped_indices?: number[];
}

export class SaveGrammarDraftDto {
  @IsInt() @Min(0) expected_revision: number;
  @IsObject() answers: Record<string, string>;
  @IsInt() @Min(0) current_index: number;
  @IsInt() @Min(0) @Max(604800) time_spent_seconds: number;
}

export interface GrammarTopicItemDto {
  _id: string;
  code: string;
  name_en: string;
  name_vi?: string;
  category: string;
  cefr_level: string;
  structure_pattern?: string;
  description_vi?: string;
  total_questions: number;
  user_accuracy?: number;
  user_attempts?: number;
  is_completed: boolean;
  is_unlocked: boolean;
}

export interface GrammarLevelSummaryDto {
  level: string;
  display_name: string;
  meaning: string;
  is_unlocked: boolean;
  total_topics: number;
  completed_topics: number;
  accuracy_rate: number;
    total_attempts: number;
    total_correct: number;
  completion_rate: number;
}

export interface GrammarQuestionItemDto {
  question_index: number;
  question_id: string;
  question_type: string;
  exercise_type: string;
  question_text_en: string;
  question_text_vi?: string;
  instruction_en?: string;
  instruction_vi?: string;
  options?: Array<{ key: string; text: string }>;
  ordering_items?: string[];
  target_vocabularies?: TargetVocabularyRef[];
}

export interface GrammarSessionResponseDto {
  session_id: string;
  grammar_knowledge_id?: string;
  topic_name_en: string;
  topic_name_vi: string;
  cefr_level: string;
  total_questions: number;
  questions: GrammarQuestionItemDto[];
}

export interface GrammarSessionResultDetailDto {
  question_index: number;
  question_id: string;
  user_answer: string;
  correct_answer: string;
  is_correct: boolean;
  explanation?: string;
  explanation_vi?: string;
  target_vocabularies?: TargetVocabularyRef[];
}

export interface GrammarSessionResultDto {
  session_id: string;
  total_questions: number;
  correct_count: number;
  incorrect_count: number;
  skipped_count: number;
  accuracy_rate: number;
  total_time_seconds: number;
  details: GrammarSessionResultDetailDto[];
}
