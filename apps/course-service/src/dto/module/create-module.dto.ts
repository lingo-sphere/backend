/**
 * @file create-module.dto.ts
 * @description DTO xác thực dữ liệu khi tạo mới chương học trong khóa học
 */

import { IsObject, IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString, Min, Max } from 'class-validator';

export class CreateModuleDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(240)
  challenge_duration_minutes?: number;

  @IsOptional()
  @IsObject()
  assessment_config?: Record<string, any>;

  @IsString({ message: 'Tiêu đề chương học phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Tiêu đề chương học không được để trống' })
  title: string;

  @IsString({ message: 'Mô tả chương học phải là chuỗi ký tự' })
  @IsOptional()
  description?: string;

  @IsInt({ message: 'Thứ tự chương học phải là số nguyên' })
  @Min(1, { message: 'Thứ tự chương học phải lớn hơn hoặc bằng 1' })
  @IsOptional()
  order_index?: number;

  @IsBoolean({ message: 'Cho phép học thử miễn phí phải là Boolean (true/false)' })
  @IsOptional()
  is_free_preview?: boolean;

  @IsString({ message: 'URL file lý thuyết của chương phải là chuỗi' })
  @IsOptional()
  theory_file_url?: string;

  @IsString({ message: 'Tên file lý thuyết của chương phải là chuỗi' })
  @IsOptional()
  theory_file_name?: string;

  @IsString({ message: 'ID bài thi Challenge Test phải là chuỗi' })
  @IsOptional()
  challenge_test_exam_id?: string;

  @IsInt({ message: 'Điểm vượt qua Challenge Test phải là số nguyên' })
  @Min(0, { message: 'Điểm tối thiểu là 0' })
  @IsOptional()
  challenge_passing_score?: number;

  @IsString({ message: 'ID bài thi Post-mini Test phải là chuỗi' })
  @IsOptional()
  post_mini_test_exam_id?: string;

  @IsInt({ message: 'Điểm vượt qua Post-mini Test phải là số nguyên' })
  @Min(0, { message: 'Điểm tối thiểu là 0' })
  @IsOptional()
  post_mini_passing_score?: number;

  @IsString({ message: 'Đề bài Speaking phải là chuỗi' })
  @IsOptional()
  speaking_prompt?: string;

  @IsString({ message: 'URL file đề bài Speaking phải là chuỗi' })
  @IsOptional()
  speaking_file_url?: string;

  @IsString({ message: 'Đề bài Writing phải là chuỗi' })
  @IsOptional()
  writing_prompt?: string;

  @IsString({ message: 'URL file đề bài Writing phải là chuỗi' })
  @IsOptional()
  writing_file_url?: string;
}
