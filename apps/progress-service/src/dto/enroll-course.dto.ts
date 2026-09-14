// DTO ghi danh học viên vào khóa học và khởi tạo tiến độ học tập ban đầu.

import { IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';

export class EnrollCourseDto {
  @IsString({ message: 'ID khóa học phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'ID khóa học không được để trống' })
  course_id: string;

  @IsInt({ message: 'Tổng số bài học phải là số nguyên' })
  @Min(1, { message: 'Tổng số bài học của khóa học phải lớn hơn hoặc bằng 1' })
  @IsOptional()
  total_lessons_count?: number;

  @IsInt({ message: 'Tổng số chương học phải là số nguyên' })
  @Min(1, { message: 'Tổng số chương học phải lớn hơn hoặc bằng 1' })
  @IsOptional()
  total_modules_count?: number;
}
