/**
 * @file start-exam-attempt.dto.ts
 * @description DTO bắt đầu lượt làm bài thi (Full Test hoặc Practice Part)
 */

import { IsArray, IsEnum, IsNumber, IsOptional } from 'class-validator';
import { AttemptType } from '@apps/exam-service/src/schemas/exam-attempt.schema';

export class StartExamAttemptDto {
  @IsOptional()
  @IsEnum(AttemptType)
  attempt_type?: string;

  @IsOptional()
  @IsNumber()
  target_part?: number;

  @IsOptional()
  @IsArray()
  target_parts?: number[];
}
