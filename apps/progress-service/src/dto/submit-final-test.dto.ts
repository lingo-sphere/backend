// DTO nộp kết quả bài kiểm tra tốt nghiệp khóa học Final Test.

import { IsArray, IsInt, IsOptional, IsString, Min } from 'class-validator';

export interface SubmittedFinalTestAnswerItem {
  question_index?: number;
  question_id?: string;
  selected_option?: string;
  selected_index?: number;
}

export class SubmitFinalTestDto {
  @IsOptional()
  @IsString()
  session_id?: string;

  @IsString({ message: 'ID lượt làm bài thi Final test phải là chuỗi' })
  @IsOptional()
  final_test_attempt_id?: string;

  @IsInt({ message: 'Điểm số đạt được phải là số nguyên' })
  @Min(0, { message: 'Điểm số tối thiểu là 0' })
  @IsOptional()
  score?: number;

  @IsInt()
  @IsOptional()
  correct_count?: number;

  @IsInt()
  @IsOptional()
  total_questions?: number;

  @IsArray({ message: 'Danh sách đáp án phải là mảng' })
  @IsOptional()
  answers?: SubmittedFinalTestAnswerItem[];
}
