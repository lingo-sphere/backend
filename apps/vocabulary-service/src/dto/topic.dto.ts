/**
 * @file topic.dto.ts
 * @description DTO nhóm từ vựng và chủ đề bài học
 */

import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateTopicDto {
  @IsNotEmpty({ message: 'Tên tiếng Anh không được để trống' })
  @IsString()
  name_en: string;

  @IsNotEmpty({ message: 'Tên tiếng Việt không được để trống' })
  @IsString()
  name_vi: string;

  @IsOptional()
  @IsString()
  slug?: string;

  @IsOptional()
  @IsString()
  description_en?: string;

  @IsOptional()
  @IsString()
  description_vi?: string;

  @IsOptional()
  @IsString()
  parent_topic_id?: string;

  @IsOptional()
  @IsString()
  cefr_level?: string;

  @IsOptional()
  @IsString()
  icon_url?: string;

  @IsOptional()
  @IsString()
  cover_image_url?: string;
}
