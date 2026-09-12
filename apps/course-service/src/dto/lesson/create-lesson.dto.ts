/**
 * @file create-lesson.dto.ts
 * @description DTO xác thực dữ liệu khi tạo mới bài học video/lý thuyết
 */

import { IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';
import { LessonType } from '@apps/course-service/src/schemas/course-lesson.schema';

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

  @IsString({ message: 'URL file lý thuyết của bài học phải là chuỗi' })
  @IsOptional()
  theory_file_url?: string;

  @IsString({ message: 'Tên file lý thuyết của bài học phải là chuỗi' })
  @IsOptional()
  theory_file_name?: string;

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
