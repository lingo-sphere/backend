import { IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';

export class EnrollCourseDto {
  @IsString({ message: 'ID khóa học phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'ID khóa học không được để trống' })
  course_id: string;

  @IsInt({ message: 'Tổng số bài học phải là số nguyên' })
  @Min(1, { message: 'Tổng số bài học của khóa học phải lớn hơn hoặc bằng 1' })
  total_lessons_count: number;
}

export class CompleteLessonDto {
  @IsString({ message: 'ID khóa học phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'ID khóa học không được để trống' })
  course_id: string;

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
}
