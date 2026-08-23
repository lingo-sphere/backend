import { IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';
import { AchievementCategory } from '@apps/user-service/src/schemas/achievement.schema';

export class CreateAchievementDto {
  @IsNotEmpty()
  @IsString()
  code: string;

  @IsNotEmpty()
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  name_vi?: string;

  @IsNotEmpty()
  @IsString()
  description: string;

  @IsOptional()
  @IsString()
  description_vi?: string;

  @IsOptional()
  @IsString()
  icon_url?: string;

  @IsNotEmpty()
  @IsEnum(AchievementCategory)
  category: string;

  @IsNotEmpty()
  @IsNumber()
  required_value: number;

  @IsOptional()
  @IsNumber()
  reward_xp?: number;

  @IsOptional()
  @IsNumber()
  reward_gems?: number;

  @IsOptional()
  @IsNumber()
  tier?: number;
}
