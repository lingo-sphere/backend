/**
 * @file review-session.dto.ts
 * @description DTO phiên ôn tập từ vựng ngắt quãng (Spaced Repetition)
 */

import { IsArray, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class StartReviewSessionDto {
  @IsOptional()
  @IsString()
  deck_id?: string;

  @IsNotEmpty()
  @IsString()
  session_mode: string;

  @IsOptional()
  @IsString()
  review_type?: string;
}

export class SubmitReviewCardDto {
  @IsNotEmpty()
  @IsString()
  lexical_item_id: string;

  @IsOptional()
  @IsString()
  card_id?: string;

  @IsOptional()
  @IsString()
  user_answer?: string;

  @IsNotEmpty()
  is_correct: boolean;

  @IsOptional()
  time_spent_seconds?: number;

  @IsOptional()
  hints_used?: number;
}

export class SubmitReviewSessionDto {
  @IsNotEmpty()
  @IsArray()
  items: SubmitReviewCardDto[];

  @IsOptional()
  duration_seconds?: number;
}
