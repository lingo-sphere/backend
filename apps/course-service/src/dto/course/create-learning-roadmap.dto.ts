/**
 * @file create-learning-roadmap.dto.ts
 * @description DTO xác thực dữ liệu khi tạo/cập nhật Lộ trình học tập (Learning Roadmap)
 */

import { IsArray, IsBoolean, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Max, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export class RoadmapStageDto {
  @IsInt({ message: 'Thứ tự chặng phải là số nguyên' })
  @Min(1)
  stage_order: number;

  @IsString({ message: 'Tên chặng phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Tên chặng không được để trống' })
  stage_title: string;

  @IsString()
  @IsOptional()
  stage_description?: string;

  @IsString({ message: 'Mã khóa học không được để trống' })
  @IsNotEmpty()
  course_id: string;

  @IsString()
  @IsOptional()
  target_band?: string;

  @IsString()
  @IsOptional()
  checkpoint_exam_id?: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  passing_score?: number;

  @IsBoolean()
  @IsOptional()
  is_optional?: boolean;
}

export class CreateLearningRoadmapDto {
  @IsString({ message: 'Tiêu đề lộ trình không được để trống' })
  @IsNotEmpty()
  title: string;

  @IsString()
  @IsOptional()
  slug?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  thumbnail_url?: string;

  @IsString()
  @IsOptional()
  skills_focus?: string; // '2SKILLS' | '4SKILLS'

  @IsInt()
  @Min(0)
  @Max(990)
  @IsOptional()
  target_score?: number;

  @IsInt()
  @Min(0)
  @Max(990)
  @IsOptional()
  min_entry_score?: number;

  @IsInt()
  @Min(0)
  @Max(990)
  @IsOptional()
  max_entry_score?: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RoadmapStageDto)
  @IsOptional()
  stages?: RoadmapStageDto[];

  @IsNumber()
  @Min(0)
  @IsOptional()
  bundle_price?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  original_price?: number;

  @IsBoolean()
  @IsOptional()
  is_published?: boolean;
}
