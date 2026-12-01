/**
 * @file writing-exercise.dto.ts
 * @description DTO cho bài tập viết
 */

import { IsBoolean, IsArray, IsNotEmpty, IsNumber, IsOptional, IsString, IsUUID, IsMongoId } from 'class-validator';

export class CreateWritingExerciseDto {
  @IsOptional() @IsString() grading_standard?: 'PRACTICAL' | 'TOEIC';
  @IsOptional() @IsArray() task_requirements?: string[];
  @IsOptional() @IsString() image_description?: string;
  @IsNotEmpty() @IsString() title: string;
  @IsOptional() @IsString() title_vi?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() description_vi?: string;
  @IsOptional() @IsString() exercise_type?: string;
  @IsOptional() @IsString() context_id?: string;
  @IsOptional() @IsArray() context_path?: string[];
  @IsOptional() @IsString() grammar_knowledge_id?: string;
  @IsOptional() @IsString() instruction_en?: string;
  @IsOptional() @IsString() instruction_vi?: string;
  @IsOptional() @IsString() prompt_text?: string;
  @IsOptional() @IsString() prompt_text_vi?: string;
  @IsOptional() @IsString() prompt_image_id?: string;
  @IsOptional() @IsString() source_text?: string;
  @IsOptional() @IsString() source_text_vi?: string;
  @IsOptional() @IsArray() word_pool?: string[];
  @IsOptional() @IsString() word_pool_instruction?: string;
  @IsOptional() @IsString() reference_answer?: string;
  @IsOptional() @IsArray() alternative_answers?: string[];
  @IsOptional() @IsArray() keywords?: string[];
  @IsOptional() @IsArray() target_grammar_structures?: string[];
  @IsOptional() rubric?: { task_achievement?: number; vocabulary?: number; grammar?: number; coherence_cohesion?: number; naturalness?: number; register?: number };
  @IsOptional() @IsNumber() min_words?: number;
  @IsOptional() @IsNumber() max_words?: number;
  @IsOptional() @IsString() difficulty_level?: string;
  @IsOptional() @IsString() cefr_level?: string;
  @IsOptional() @IsString() creator_id?: string;
}

export class SubmitWritingSubmissionDto {
  @IsOptional() @IsBoolean() async_grading?: boolean;
  @IsOptional() @IsMongoId() review_session_id?: string;
  @IsOptional() @IsUUID(4) request_id?: string;
  @IsNotEmpty() @IsString() exercise_id: string;
  @IsOptional() @IsString() session_id?: string;
  @IsNotEmpty() @IsString() user_content: string;
  @IsOptional() @IsNumber() time_spent_seconds?: number;

  @IsOptional() @IsString() parent_submission_id?: string;
  @IsOptional() @IsNumber() version_number?: number;
  @IsOptional() @IsArray() scaffold_blocks?: Array<{ block_id?: string; title?: string; content?: string }>;
}
