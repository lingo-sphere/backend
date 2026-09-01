/**
 * @file practice-session.dto.ts
 * @description DTO phiên làm bài luyện tập của học viên
 */

import { IsArray, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class StartPracticeSessionDto {
  @IsNotEmpty()
  @IsString()
  session_type: string;

  @IsNotEmpty()
  @IsString()
  domain: string;

  @IsOptional()
  @IsString()
  source?: string;

  @IsOptional()
  @IsString()
  source_id?: string;
}

export class SubmitAnswerDto {
  @IsNotEmpty()
  @IsString()
  question_id: string;

  @IsNotEmpty()
  @IsString()
  user_answer: string;

  @IsOptional()
  time_spent_seconds?: number;

  @IsOptional()
  hints_used?: number;

  @IsOptional()
  confidence_level?: number;
}

export class SubmitPracticeSessionDto {
  @IsNotEmpty()
  @IsArray()
  answers: SubmitAnswerDto[];

  @IsOptional()
  duration_seconds?: number;
}
