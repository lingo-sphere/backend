/**
 * @file subscription-plan.dto.ts
 * @description DTO định nghĩa gói dịch vụ thành viên (Subscription Plan)
 */

import { IsArray, IsBoolean, IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';
import { PlanType } from '@apps/user-service/src/schemas/subscription-plan.schema';

export class CreateSubscriptionPlanDto {
  @IsNotEmpty({ message: 'Tên tiếng Anh không được để trống' })
  @IsString()
  name_en: string;

  @IsNotEmpty({ message: 'Tên tiếng Việt không được để trống' })
  @IsString()
  name_vi: string;

  @IsNotEmpty({ message: 'Slug không được để trống' })
  @IsString()
  slug: string;

  @IsNotEmpty()
  @IsEnum(PlanType)
  plan_type: string;

  @IsOptional()
  @IsNumber()
  tier?: number;

  @IsOptional()
  @IsNumber()
  price?: number;

  @IsOptional()
  @IsNumber()
  original_price?: number;

  @IsOptional()
  @IsString()
  discount?: string;

  @IsOptional()
  @IsNumber()
  duration_days?: number;

  @IsOptional()
  @IsString()
  billing_cycle?: string;

  @IsOptional()
  @IsArray()
  features?: string[];

  @IsOptional()
  @IsBoolean()
  is_popular?: boolean;

  @IsOptional()
  @IsNumber()
  price_monthly?: number;

  @IsOptional()
  @IsNumber()
  price_yearly?: number;

  @IsOptional()
  @IsNumber()
  ai_evaluation_quota_monthly?: number;

  @IsOptional()
  @IsBoolean()
  ai_evaluation_unlimited?: boolean;

  @IsOptional()
  @IsNumber()
  ai_translation_quota_monthly?: number;

  @IsOptional()
  @IsBoolean()
  ai_translation_unlimited?: boolean;

  @IsOptional()
  @IsNumber()
  ai_chat_quota_monthly?: number;

  @IsOptional()
  @IsBoolean()
  ai_chat_unlimited?: boolean;

  @IsOptional()
  @IsBoolean()
  is_premium?: boolean;

  @IsOptional()
  @IsBoolean()
  has_full_toeic_access?: boolean;

  @IsOptional()
  @IsBoolean()
  has_full_grammar_access?: boolean;
}

export class UpdateSubscriptionPlanDto {
  @IsOptional()
  @IsString()
  name_en?: string;

  @IsOptional()
  @IsString()
  name_vi?: string;

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsNumber()
  price?: number;

  @IsOptional()
  @IsNumber()
  original_price?: number;

  @IsOptional()
  @IsString()
  discount?: string;

  @IsOptional()
  @IsNumber()
  duration_days?: number;

  @IsOptional()
  @IsString()
  billing_cycle?: string;

  @IsOptional()
  @IsArray()
  features?: string[];

  @IsOptional()
  @IsBoolean()
  is_popular?: boolean;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @IsOptional()
  @IsNumber()
  price_monthly?: number;

  @IsOptional()
  @IsNumber()
  price_quarterly?: number;

  @IsOptional()
  @IsNumber()
  price_yearly?: number;

  @IsOptional()
  @IsNumber()
  price_lifetime?: number;
}
