/**
 * @file learning-settings.dto.ts
 * @description DTO cài đặt số lượng từ vựng học mỗi ngày
 */

import { IsBoolean, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class UpdateLearningSettingsDto {
  @IsInt()
  @Min(1)
  @Max(100)
  @IsOptional()
  daily_new_words_target?: number;

  @IsInt()
  @Min(1)
  @Max(200)
  @IsOptional()
  daily_review_target?: number;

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
