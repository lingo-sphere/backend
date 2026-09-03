/**
 * @file complete-lesson.dto.ts
 * @description DTO ghi nhận hoàn thành bài học và cập nhật tiến độ
 */

import { IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';

export class CompleteLessonDto {
  @IsString({ message: 'ID khóa học phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'ID khóa học không được để trống' })
  course_id: string;

  @IsString({ message: 'ID chương học phải là chuỗi ký tự' })
  @IsOptional()
  module_id?: string;

  @IsString({ message: 'ID bài học phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'ID bài học không được để trống' })
  lesson_id: string;

  @IsInt({ message: 'Điểm số bài học phải là số nguyên' })
  @Min(0, { message: 'Điểm số không được nhỏ hơn 0' })
  @IsOptional()
  score?: number;

  @IsInt({ message: 'Thời gian học phải là số nguyên (giây)' })
  @Min(0, { message: 'Thời gian học không được nhỏ hơn 0' })
  @IsOptional()
  time_spent_seconds?: number;

  @IsOptional()
  is_completed?: boolean;
}
