// DTO khởi tạo phiên làm bài kiểm tra khóa học.

import { IsArray, IsBoolean, IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';

export class StartCourseTestSessionDto {
  @IsNotEmpty({ message: 'test_type không được để trống' })
  @IsString({ message: 'test_type phải là chuỗi' })
  test_type: string;

  @IsOptional()
  @IsNumber({}, { message: 'duration_minutes phải là số' })
  duration_minutes?: number;

  @IsOptional()
  @IsNumber({}, { message: 'passing_score phải là số' })
  passing_score?: number;

  @IsOptional()
  @IsNumber({}, { message: 'order_index phải là số' })
  order_index?: number;

  @IsOptional()
  @IsArray({ message: 'raw_questions phải là mảng câu hỏi' })
  raw_questions?: Array<Record<string, unknown>>;

  @IsOptional()
  @IsBoolean({ message: 'retry phải là boolean' })
  retry?: boolean;
}
