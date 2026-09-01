/**
 * @file submit-final-test.dto.ts
 * @description DTO nộp bài kiểm tra tốt nghiệp khóa học (Final Test)
 */

import { IsArray, IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';

export class SubmitFinalTestDto {
  @IsString({ message: 'ID lượt làm bài thi Final test phải là chuỗi' })
  @IsNotEmpty({ message: 'ID lượt làm bài không được để trống' })
  final_test_attempt_id: string;

  @IsInt({ message: 'Điểm số đạt được phải là số nguyên' })
  @Min(0, { message: 'Điểm số tối thiểu là 0' })
  @IsNotEmpty({ message: 'Điểm số không được để trống' })
  score: number;

  @IsArray({ message: 'Danh sách chi tiết câu làm phải là Array' })
  @IsOptional()
  answers?: Array<{
    question_id: string;
    question_text?: string;
    user_answer: string;
    correct_answer: string;
    is_correct: boolean;
  }>;
}
