// DTO nhận xét và chỉnh sửa điểm bài làm kiểm tra khóa học.

import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsNumber, IsOptional, IsString, Max, Min, ValidateNested } from 'class-validator';

export class QuestionReviewItemDto {
  @IsNumber({}, { message: 'question_index phải là số nguyên' })
  question_index: number;

  @IsOptional()
  @IsBoolean({ message: 'is_correct phải là boolean' })
  is_correct?: boolean;

  @IsOptional()
  @IsNumber({}, { message: 'score phải là số' })
  score?: number;

  @IsOptional()
  @IsString({ message: 'feedback phải là chuỗi' })
  feedback?: string;
}

export class ReviewCourseTestSessionDto {
  @IsOptional()
  @IsNumber({}, { message: 'score phải là số' })
  @Min(0, { message: 'Điểm số không được nhỏ hơn 0' })
  @Max(100, { message: 'Điểm số không được vượt quá 100' })
  score?: number;

  @IsOptional()
  @IsString({ message: 'teacher_feedback phải là chuỗi' })
  teacher_feedback?: string;

  @IsOptional()
  @IsArray({ message: 'question_reviews phải là mảng' })
  @ValidateNested({ each: true })
  @Type(() => QuestionReviewItemDto)
  question_reviews?: QuestionReviewItemDto[];
}

