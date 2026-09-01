/**
 * @file ai-recommendation.dto.ts
 * @description DTO gợi ý lộ trình học tập cá nhân hóa từ AI
 */

import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { AiRecommendationType } from '@apps/ai-service/src/schemas/ai-recommendation.schema';

export class GenerateRecommendationDto {
  @IsOptional()
  @IsEnum(AiRecommendationType)
  recommendation_type?: string;

  @IsOptional()
  weak_areas?: string[];

  @IsOptional()
  target_band?: string;

  @IsOptional()
  toeic_score?: number;
}

export class ActionRecommendationDto {
  @IsNotEmpty({ message: 'user_feedback không được để trống' })
  @IsString()
  user_feedback: 'ACCEPTED' | 'DISMISSED' | 'COMPLETED';
}
