/**
 * @file ai-test-explanation.dto.ts
 * @description DTO định nghĩa và xác thực cấu trúc dữ liệu truyền tải qua API
 */

import { IsArray, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class WrongQuestionItemDto {
  @IsOptional()
  question_number?: number;

  @IsString({ message: 'Nội dung câu hỏi phải là chuỗi' })
  @IsNotEmpty({ message: 'Nội dung câu hỏi không được để trống' })
  question_text: string;

  @IsOptional()
  options?: Record<string, string>;

  @IsString({ message: 'Đáp án học viên chọn phải là chuỗi' })
  @IsNotEmpty({ message: 'Đáp án học viên chọn không được để trống' })
  user_selected_answer: string;

  @IsString({ message: 'Đáp án đúng phải là chuỗi' })
  @IsNotEmpty({ message: 'Đáp án đúng không được để trống' })
  correct_answer: string;

  @IsOptional()
  category?: string;
}

export class ExplainTestErrorsDto {
  @IsString({ message: 'Tên bài kiểm tra phải là chuỗi' })
  @IsNotEmpty({ message: 'Tên bài kiểm tra không được để trống' })
  test_title: string;

  @IsString({ message: 'Loại bài test phải là chuỗi' })
  @IsOptional()
  test_type?: string;

  @IsArray({ message: 'Danh sách câu hỏi sai phải là mảng' })
  @IsNotEmpty({ message: 'Danh sách câu hỏi sai không được để trống' })
  wrong_questions: WrongQuestionItemDto[];
}
