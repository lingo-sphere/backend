/**
 * @file daily-journal.dto.ts
 * @description DTO cho nhật ký hằng ngày
 */

import { IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';

export class SubmitDailyJournalDto {
  @IsOptional() @IsString() theme?: string;
  @IsOptional() @IsString() theme_vi?: string;
  @IsNotEmpty() @IsString() content: string;
  @IsOptional() @IsNumber() word_count?: number;
}
