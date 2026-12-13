import { TeacherGradingInput } from '@libs/common/src/utils/teacher-grading.util';
/**
 * @file skill-submission.dto.ts
 * @description DTO định nghĩa dữ liệu cho bài nộp Speaking, Writing và cập nhật điểm giáo viên
 */

import { IsIn, IsNotEmpty, IsOptional, IsString, IsNumber, IsObject, IsInt, Min, Max, IsBoolean } from 'class-validator';

export class SubmitSpeakingDto {
  @IsOptional() @IsBoolean() async_grading?: boolean;
  /** Thứ tự câu Speaking/Writing trong đề (mặc định 0) */
  @IsOptional() @IsInt() @Min(0) @Max(50) task_index?: number;
  @IsOptional()
  @IsString()
  session_id?: string;

  @IsOptional()
  @IsString()
  audio_mime_type?: string;

  @IsNotEmpty()
  @IsString()
  audio_url: string;

  @IsOptional()
  @IsString()
  module_id?: string;

  @IsOptional()
  @IsString()
  test_type?: string;

  @IsOptional()
  @IsString()
  prompt?: string;

  @IsOptional()
  @IsString()
  user_name?: string;

  @IsOptional()
  @IsString()
  user_email?: string;
}

export class SubmitWritingDto {
  @IsOptional() @IsBoolean() async_grading?: boolean;
  /** Thứ tự câu Speaking/Writing trong đề (mặc định 0) */
  @IsOptional() @IsInt() @Min(0) @Max(50) task_index?: number;
  @IsOptional()
  @IsString()
  session_id?: string;

  @IsNotEmpty()
  @IsString()
  essay_text: string;

  @IsOptional()
  @IsString()
  module_id?: string;

  @IsOptional()
  @IsString()
  test_type?: string;

  @IsOptional()
  @IsString()
  prompt?: string;

  @IsOptional()
  @IsString()
  user_name?: string;

  @IsOptional()
  @IsString()
  user_email?: string;
}

export class TeacherReviewSubmissionDto {
  @IsOptional() @IsIn(['KEEP_AI', 'ADJUST']) decision?: 'KEEP_AI' | 'ADJUST';
  @IsInt() @Min(0) expected_revision: number;
  @IsOptional() @IsObject() teacher_grading?: TeacherGradingInput;
  @IsNotEmpty()
  @IsNumber()
  @Min(0)
  @Max(100)
  teacher_score: number;

  @IsOptional()
  @IsString()
  teacher_feedback?: string;
}
