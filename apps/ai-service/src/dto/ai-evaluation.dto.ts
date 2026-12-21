import { WritingTask } from '@libs/common/src/utils/writing-grading.util';
// DTO định nghĩa dữ liệu cho đánh giá AI, giải thích câu sai và sinh câu hỏi trắc nghiệm.

import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, ValidateNested, IsBoolean, IsNumber, MaxLength, IsIn, IsArray, IsEnum, IsInt, IsNotEmpty, IsObject, IsOptional, IsString, Max, Min } from 'class-validator';
import {
  AiEvaluationType,
  AiSourceService,
  AiSourceType,
} from '@apps/ai-service/src/schemas/ai-evaluation-result.schema';

export class EvaluateSubmissionDto {
  @IsOptional() @IsString() exercise_id?: string;
  @IsOptional() @IsString() exercise_title?: string;
  @IsNotEmpty({ message: 'source_service không được để trống' })
  @IsEnum(AiSourceService, { message: 'source_service phải là PRACTICE, EXAM, VOCABULARY hoặc COURSE' })
  source_service: string;

  @IsNotEmpty({ message: 'source_type không được để trống' })
  @IsEnum(AiSourceType, { message: 'source_type không hợp lệ' })
  source_type: string;

  @IsNotEmpty({ message: 'source_id không được để trống' })
  @IsString()
  source_id: string;

  @IsNotEmpty({ message: 'evaluation_type không được để trống' })
  @IsEnum(AiEvaluationType, { message: 'evaluation_type phải là SPEAKING, WRITING, LISTENING, VOCABULARY, GRAMMAR hoặc TOEIC_ANALYSIS' })
  evaluation_type: string;

  @IsNotEmpty({ message: 'input_data không được để trống' })
  @IsObject()
  input_data: Omit<Partial<WritingTask>, 'grading_version'> & {
    grading_version?: WritingTask['grading_version'] | 'speaking-v4';
    task_policy_version?: string;
    speaking_prompt_version?: string;
    student_submission?: string;
    audio_transcription?: string;
    task_prompt?: string;
    question_context?: string;
    target_band?: string;
    rubric?: Record<string, unknown>;
    student_answers?: unknown[];
    writing_level?: string;
    audio_data?: string;
    reference_text?: string;
    audio_mime_type?: string;
    dialogue_scenario?: Record<string, unknown>;
    target_phonetics?: string[];
    task_image?: { data: string; mime_type: string };
    dialogue_turns_audio?: Array<{
      turn_number: number;
      speaker: string;
      text?: string;
      audio_data: string;
      mime_type?: string;
    }>;
    context_id?: string;
    context_name?: string;
    target_grammar?: string[];
    target_grammar_names?: string[];
    expected_structure?: string[];
    expected_keywords?: string[];
    target_keywords?: string[];
    cefr_level?: string;
    difficulty_level?: string;
    duration_seconds?: number;
    words_per_minute?: number;
    exercise_type?: string;
  };

  @IsOptional()
  @IsString()
  model_id?: string;

  @IsOptional()
  @IsString()
  prompt_id?: string;

  @IsOptional()
  @IsBoolean()
  bypass_retry_cooldown?: boolean;
}

export class WrongQuestionDetailDto {
  @IsOptional() @IsString()
  skill_type?: string;

  @IsOptional() @IsString()
  domain?: string;

  @IsOptional() @IsArray() options?: Array<{ key: string; text: string }>;
  @IsOptional() @IsObject() question_context?: Record<string, unknown>;
  @IsOptional()
  question_number?: number;

  @IsNotEmpty()
  @IsString()
  question_text: string;

  @IsNotEmpty()
  @IsString()
  user_selected_answer: string;

  @IsNotEmpty()
  @IsString()
  correct_answer: string;

  @IsOptional()
  @IsString()
  category?: string;
}

export class ExplainTestErrorsDto {
  @IsOptional() @IsObject() reading_context?: Record<string, unknown>;
  @IsOptional()
  @IsString()
  test_title?: string;

  @IsOptional()
  @IsString()
  test_type?: string;

  @IsArray()
  @IsNotEmpty()
  wrong_questions: WrongQuestionDetailDto[];
}

export class TeacherGenerateQuizDto {
  @IsNotEmpty({ message: 'Nội dung hoặc chủ đề không được để trống' })
  @IsString()
  content_or_topic: string;

  @IsInt()
  @Min(1)
  @Max(20)
  @IsOptional()
  question_count?: number;

  @IsString()
  @IsOptional()
  cefr_level?: string;
}

export class GenerateTopicQuestionsDto {
  @IsNotEmpty({ message: 'Chủ đề luyện đề không được để trống' })
  @IsString()
  topic: string;

  @IsOptional()
  @IsString()
  skill?: string;

  @IsInt()
  @Min(1)
  @Max(20)
  @IsOptional()
  count?: number;

  @IsString()
  @IsOptional()
  difficulty?: string;
}

export class SampleMistakeItemDto {
  @IsString() @IsNotEmpty() @MaxLength(100) id: string;
  @IsString() @IsNotEmpty() @MaxLength(3000) question: string;
  @IsString() @MaxLength(2000) user_answer: string;
  @IsString() @IsNotEmpty() @MaxLength(2000) correct_answer: string;
  @IsOptional() @IsString() @MaxLength(2000) explanation?: string;
  @IsOptional() @IsString() @MaxLength(12000) context?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(12) options?: unknown[];
}

export class WeaknessToDiagnoseDto {
  @IsString() @IsNotEmpty() @MaxLength(200) topic_id: string;
  @IsString() @IsNotEmpty() @MaxLength(500) topic_name: string;
  @IsIn(['grammar', 'reading', 'listening', 'writing', 'speaking', 'vocabulary', 'pronunciation']) skill: string;
  @IsNumber() @Min(0) @Max(100) accuracy_rate: number;
  @IsInt() @Min(0) total_mistakes: number;
  @IsInt() @Min(1) total_attempts: number;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(3) @ValidateNested({ each: true }) @Type(() => SampleMistakeItemDto)
  sample_mistakes: SampleMistakeItemDto[];
}

export class DiagnoseWeaknessesDto {
  @IsString() @IsNotEmpty() @MaxLength(200) request_id: string;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(10) @ValidateNested({ each: true }) @Type(() => WeaknessToDiagnoseDto)
  weaknesses: WeaknessToDiagnoseDto[];
  @IsOptional() @IsInt() @Min(0) blind_spots_count?: number;
}
