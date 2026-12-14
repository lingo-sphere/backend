/**
 * @file update-course.dto.ts
 * @description DTO xác thực dữ liệu khi cập nhật thông tin khóa học
 */

import { IsObject, IsArray, IsEnum, IsInt, IsOptional, IsString, Min, Max } from 'class-validator';
import { CourseCategory, SkillType } from '@apps/course-service/src/schemas/course.schema';

export class UpdateCourseDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(240)
  final_test_duration_minutes?: number;

  @IsOptional()
  @IsObject()
  assessment_config?: Record<string, any>;

  @IsString({ message: 'Tên khóa học phải là chuỗi ký tự' })
  @IsOptional()
  title?: string;

  @IsString({ message: 'Slug khóa học phải là chuỗi ký tự' })
  @IsOptional()
  slug?: string;

  @IsString({ message: 'Mô tả khóa học phải là chuỗi ký tự' })
  @IsOptional()
  description?: string;

  @IsString({ message: 'Ảnh đại diện khóa học phải là chuỗi ký tự' })
  @IsOptional()
  thumbnail_url?: string;

  @IsString({ message: 'URL tài liệu tổng quan khóa học phải là chuỗi ký tự' })
  @IsOptional()
  document_url?: string;

  @IsString({ message: 'Tên tài liệu tổng quan khóa học phải là chuỗi ký tự' })
  @IsOptional()
  document_name?: string;

  @IsOptional()
  target_score?: number;

  @IsEnum(CourseCategory, { message: 'Danh mục khóa học không hợp lệ' })
  @IsOptional()
  category?: CourseCategory;

  @IsArray({ message: 'Danh sách kỹ năng phải là một mảng' })
  @IsEnum(SkillType, { each: true, message: 'Kỹ năng không hợp lệ (LISTENING, READING, SPEAKING, WRITING)' })
  @IsOptional()
  skills?: SkillType[];

  @IsInt({ message: 'Giá khóa học phải là số nguyên' })
  @IsOptional()
  price?: number;

  @IsInt({ message: 'Giá khuyến mãi phải là số nguyên' })
  @IsOptional()
  discount_price?: number;

  @IsString({ message: 'ID bài thi Pre-test phải là chuỗi' })
  @IsOptional()
  pre_test_exam_id?: string;

  @IsString({ message: 'ID bài thi Final-test phải là chuỗi' })
  @IsOptional()
  final_test_exam_id?: string;

  @IsInt({ message: 'Điểm đạt bài thi cuối khóa phải là số nguyên' })
  @IsOptional()
  final_test_passing_score?: number;

  @IsArray({ message: 'Danh sách câu hỏi bài thi cuối khóa phải là mảng' })
  @IsOptional()
  final_test_questions?: Array<Record<string, unknown>>;

  @IsString({ message: 'URL audio bài thi cuối khóa phải là chuỗi' })
  @IsOptional()
  final_test_audio_url?: string;

  @IsString({ message: 'Đề bài thi Nói cuối khóa phải là chuỗi' })
  @IsOptional()
  final_test_speaking_prompt?: string;

  @IsString({ message: 'URL file đề thi Nói cuối khóa phải là chuỗi' })
  @IsOptional()
  final_test_speaking_file_url?: string;

  @IsString({ message: 'Đề bài thi Viết cuối khóa phải là chuỗi' })
  @IsOptional()
  final_test_writing_prompt?: string;

  @IsString({ message: 'URL file đề thi Viết cuối khóa phải là chuỗi' })
  @IsOptional()
  final_test_writing_file_url?: string;

  @IsOptional()
  is_published?: boolean;

  @IsOptional()
  modules?: Array<Record<string, unknown>>;
}
