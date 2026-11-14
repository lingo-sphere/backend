import { WritingTask } from '@libs/common/src/utils/writing-grading.util';
// DTO định nghĩa dữ liệu cho đánh giá AI, giải thích câu sai và sinh câu hỏi trắc nghiệm.

import { IsArray, IsEnum, IsInt, IsNotEmpty, IsObject, IsOptional, IsString, Max, Min } from 'class-validator';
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
  input_data: Partial<WritingTask> & {
    task_policy_version?: string;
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
  @IsString()
  @IsNotEmpty()
  question: string;

  @IsString()
  @IsNotEmpty()
  user_answer: string;

  @IsString()
  @IsNotEmpty()
  correct_answer: string;

  @IsOptional()
  @IsString()
  explanation?: string;

  @IsOptional()
  @IsString()
  context_name?: string;

  @IsOptional()
  @IsString()
  domain?: string;
}

export class WeaknessToDiagnoseDto {
  @IsString()
  @IsNotEmpty()
  topic_name: string;

  @IsString()
  @IsNotEmpty()
  skill: string;

  @IsOptional()
  accuracy_rate?: number;

  @IsOptional()
  total_mistakes?: number;

  @IsOptional()
  total_attempts?: number;

  @IsOptional()
  @IsString()
  cefr_level?: string;

  @IsOptional()
  @IsString()
  context_name?: string;

  @IsArray()
  @IsOptional()
  sample_mistakes?: SampleMistakeItemDto[];
}

export class DiagnoseWeaknessesDto {
  @IsArray()
  @IsNotEmpty({ message: 'Danh sách điểm yếu không được để trống' })
  weaknesses: WeaknessToDiagnoseDto[];

  @IsOptional()
  @IsInt()
  blind_spots_count?: number;
}
