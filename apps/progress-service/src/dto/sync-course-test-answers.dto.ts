// DTO đồng bộ câu trả lời làm bài thi khóa học theo thời gian thực.

import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsNumber, IsOptional, IsString, ValidateNested } from 'class-validator';

export class CourseTestAnswerItemDto {
  @IsNumber({}, { message: 'question_index phải là số' })
  question_index: number;

  @IsOptional()
  @IsString({ message: 'question_id phải là chuỗi' })
  question_id?: string;

  @IsOptional()
  @IsNumber({}, { message: 'selected_index phải là số' })
  selected_index?: number;

  @IsOptional()
  @IsString({ message: 'selected_option phải là chuỗi' })
  selected_option?: string;
}

export class SyncCourseTestAnswersDto {
  @IsOptional()
  @IsBoolean()
  submit_on_exit?: boolean;

  @IsArray({ message: 'answers phải là mảng các câu trả lời' })
  @ValidateNested({ each: true })
  @Type(() => CourseTestAnswerItemDto)
  answers: CourseTestAnswerItemDto[];

  @IsOptional()
  @IsNumber({}, { message: 'time_spent_seconds phải là số' })
  time_spent_seconds?: number;
}
