/**
 * @file create-achievement.dto.ts
 * @description DTO xác thực dữ liệu khi tạo mới danh hiệu/thành tích (Achievement)
 */

import { IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';
import { AchievementRarity, AchievementType } from '@apps/user-service/src/schemas/achievement.schema';

export class CreateAchievementDto {
  @IsNotEmpty()
  @IsString()
  code: string;

  @IsNotEmpty()
  @IsString()
  name_en: string;

  @IsNotEmpty()
  @IsString()
  name_vi: string;

  @IsOptional()
  @IsString()
  description_en?: string;

  @IsOptional()
  @IsString()
  description_vi?: string;

  @IsOptional()
  @IsString()
  icon_url?: string;

  @IsOptional()
  @IsString()
  badge_color?: string;

  @IsNotEmpty()
  @IsEnum(AchievementType)
  achievement_type: string;

  @IsOptional()
  @IsEnum(AchievementRarity)
  rarity?: string;

  @IsOptional()
  @IsNumber()
  xp_reward?: number;





  @IsOptional()
  @IsNumber()
  display_order?: number;

  @IsNotEmpty()
  criteria: Record<string, any>;
}
