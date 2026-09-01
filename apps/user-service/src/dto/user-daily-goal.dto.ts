/**
 * @file user-daily-goal.dto.ts
 * @description DTO thiết lập và theo dõi mục tiêu học tập hàng ngày
 */

import { IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';
import { GoalType } from '@apps/user-service/src/schemas/user-daily-goal.schema';

export class SetDailyGoalDto {
  @IsNotEmpty()
  @IsEnum(GoalType)
  goal_type: string;

  @IsNotEmpty()
  @IsNumber()
  target_value: number;

  @IsOptional()
  @IsString()
  date?: string;
}
