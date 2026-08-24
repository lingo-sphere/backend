import { IsEnum, IsNotEmpty, IsObject, IsOptional, IsString } from 'class-validator';
import {
  AiEvaluationType,
  AiSourceService,
  AiSourceType,
} from '@apps/ai-service/src/schemas/ai-evaluation-result.schema';

export class EvaluateSubmissionDto {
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
  input_data: {
    student_submission?: string;
    audio_transcription?: string;
    task_prompt?: string;
    question_context?: string;
    target_band?: string;
    rubric?: Record<string, any>;
    student_answers?: any[];
  };

  @IsOptional()
  @IsString()
  model_id?: string;

  @IsOptional()
  @IsString()
  prompt_id?: string;
}
