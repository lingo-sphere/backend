import { IsBoolean, IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';
import { LessonType } from '@apps/course-service/src/schemas/course-lesson.schema';

export class CreateModuleDto {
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
}

export class CreateLessonDto {
  @IsString({ message: 'Tiêu đề bài học phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Tiêu đề bài học không được để trống' })
  title: string;

  @IsEnum(LessonType, { message: 'Loại bài học không hợp lệ (VIDEO, READING, FLASHCARD, PRACTICE_QUIZ)' })
  @IsOptional()
  lesson_type?: LessonType;

  @IsString({ message: 'Đường dẫn Video bài giảng phải là chuỗi ký tự' })
  @IsOptional()
  video_url?: string;

  @IsString({ message: 'Nội dung bài học HTML phải là chuỗi ký tự' })
  @IsOptional()
  content_html?: string;

  @IsString({ message: 'ID bài kiểm tra/đề thi phải là chuỗi ký tự' })
  @IsOptional()
  exam_id?: string;

  @IsInt({ message: 'Thời lượng Video phải là số nguyên (giây)' })
  @Min(0, { message: 'Thời lượng Video không được nhỏ hơn 0' })
  @IsOptional()
  duration_seconds?: number;

  @IsInt({ message: 'Thứ tự bài học phải là số nguyên' })
  @Min(1, { message: 'Thứ tự bài học phải lớn hơn hoặc bằng 1' })
  @IsOptional()
  order_index?: number;
}

export class UpdateLessonDto {
  @IsString({ message: 'Tiêu đề bài học phải là chuỗi ký tự' })
  @IsOptional()
  title?: string;

  @IsString({ message: 'Đường dẫn Video bài giảng phải là chuỗi ký tự' })
  @IsOptional()
  video_url?: string;

  @IsString({ message: 'Nội dung bài học HTML phải là chuỗi ký tự' })
  @IsOptional()
  content_html?: string;

  @IsString({ message: 'ID bài kiểm tra/đề thi phải là chuỗi ký tự' })
  @IsOptional()
  exam_id?: string;

  @IsInt({ message: 'Thời lượng Video phải là số nguyên (giây)' })
  @Min(0, { message: 'Thời lượng Video không được nhỏ hơn 0' })
  @IsOptional()
  duration_seconds?: number;

  @IsInt({ message: 'Thứ tự bài học phải là số nguyên' })
  @Min(1, { message: 'Thứ tự bài học phải lớn hơn hoặc bằng 1' })
  @IsOptional()
  order_index?: number;
}
