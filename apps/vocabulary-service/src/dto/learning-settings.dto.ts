/**
 * @file learning-settings.dto.ts
 * @description DTO cài đặt số lượng từ vựng học mỗi ngày
 */

import { IsBoolean, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class UpdateLearningSettingsDto {
  @IsInt()
  @Min(5)
  @Max(20)
  @IsOptional()
  daily_new_cards_limit?: number;

  @IsInt()
  @Min(5)
  @Max(20)
  @IsOptional()
  daily_goal?: number;

  @IsInt()
  @Min(1)
  @Max(100)
  @IsOptional()
  daily_new_words_target?: number;

  @IsInt()
  @Min(5)
  @Max(50)
  @IsOptional()
  cards_per_session?: number;

  @IsInt()
  @Min(1)
  @Max(200)
  @IsOptional()
  daily_review_target?: number;

  @IsInt()
  @Min(1)
  @Max(200)
  @IsOptional()
  daily_review_limit?: number;

  @IsBoolean()
  @IsOptional()
  audio_autoplay?: boolean;

  @IsString()
  @IsOptional()
  preferred_accent?: 'US' | 'UK';

  @IsBoolean()
  @IsOptional()
  enable_spaced_repetition?: boolean;

  @IsBoolean()
  @IsOptional()
  show_ipa?: boolean;

  @IsBoolean()
  @IsOptional()
  show_example_sentence?: boolean;
}
