/**
 * @file submit-remedial-answer.dto.ts
 * =============================================================================
 * DTO - SUBMIT REMEDIAL ANSWER
 * =============================================================================
 *
 * ENGLISH:
 *   DTO for submitting an answer in a remedial practice session.
 *   SERVER-SIDE GRADING - Server tự chấm điểm.
 *
 * VIETNAMESE:
 *   DTO để submit một câu trả lời trong phiên remedial.
 *   SERVER-SIDE GRADING - Server tự chấm điểm.
 *
 * =============================================================================
 */

import { IsNotEmpty, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class SubmitRemedialAnswerDto {
  @IsNotEmpty({ message: 'Session ID không được trống' })
  @IsString()
  session_id: string;

  @IsNotEmpty({ message: 'Question ID không được trống' })
  @IsString()
  question_id: string;

  @IsNotEmpty({ message: 'Đáp án không được trống' })
  @IsString()
  user_answer: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  time_spent_seconds?: number;
}

export class SubmitRemedialAnswerResponseDto {
  is_correct: boolean;
  correct_answer?: string;  // Chỉ trả khi sai
  explanation?: string;
  mistake_progress?: {
    mistake_id: string;
    consecutive_correct: number;
    status: string;
  };
  xp_earned?: number;
  is_session_complete?: boolean;
  session_summary?: {
    total_questions: number;
    correct_answers: number;
    score_percent: number;
  };
}
