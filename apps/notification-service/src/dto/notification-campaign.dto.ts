/**
 * @file notification-campaign.dto.ts
 * @description DTO chiến dịch thông báo gửi hàng loạt
 */

import { IsArray, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateNotificationTemplateDto {
  @IsNotEmpty()
  @IsString()
  name: string;

  @IsNotEmpty()
  @IsString()
  template_code: string;

  @IsNotEmpty()
  @IsString()
  notification_type: string;

  @IsOptional()
  @IsString()
  notification_category?: string;

  @IsNotEmpty()
  @IsString()
  title_template_en: string;

  @IsOptional()
  @IsString()
  title_template_vi?: string;

  @IsNotEmpty()
  @IsString()
  content_template_en: string;

  @IsOptional()
  @IsString()
  content_template_vi?: string;

  @IsOptional()
  @IsArray()
  variables?: string[];

  @IsOptional()
  @IsArray()
  default_channels?: string[];
}

export class CreateCampaignDto {
  @IsNotEmpty()
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  campaign_type?: string;

  @IsOptional()
  @IsString()
  notification_category?: string;

  @IsOptional()
  segment_criteria?: Record<string, any>;

  @IsOptional()
  @IsString()
  template_id?: string;

  @IsOptional()
  custom_content?: Record<string, any>;

  @IsOptional()
  @IsArray()
  channels?: string[];
}
