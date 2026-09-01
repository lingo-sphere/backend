/**
 * @file ai-model-prompt.dto.ts
 * @description DTO quản lý cấu hình System Prompt và mô hình AI
 */

import { IsArray, IsBoolean, IsEnum, IsNotEmpty, IsNumber, IsObject, IsOptional, IsString } from 'class-validator';
import { AiPromptCategory } from '@apps/ai-service/src/schemas/ai-prompt.schema';

export class CreateAiModelDto {
  @IsNotEmpty()
  @IsString()
  model_name: string;

  @IsNotEmpty()
  @IsString()
  provider: string;

  @IsArray()
  capabilities: string[];

  @IsOptional()
  @IsObject()
  pricing?: Record<string, any>;

  @IsOptional()
  @IsObject()
  default_settings?: Record<string, any>;

  @IsOptional()
  @IsNumber()
  rate_limit_per_minute?: number;

  @IsOptional()
  @IsBoolean()
  is_primary?: boolean;
}

export class CreateAiPromptDto {
  @IsNotEmpty()
  @IsString()
  name: string;

  @IsNotEmpty()
  @IsString()
  prompt_code: string;

  @IsNotEmpty()
  @IsEnum(AiPromptCategory)
  category: string;

  @IsOptional()
  @IsString()
  system_prompt?: string;

  @IsNotEmpty()
  @IsString()
  user_template: string;

  @IsOptional()
  @IsString()
  example_input?: string;

  @IsOptional()
  @IsString()
  example_output?: string;

  @IsOptional()
  @IsArray()
  variables?: string[];
}
