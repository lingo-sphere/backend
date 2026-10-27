// DTO nộp kết quả bài kiểm tra Mini-test cuối chương học.

import { IsArray, IsInt, IsOptional, IsString, Min } from 'class-validator';

export interface SubmittedPostMiniAnswerItem {
  question_index?: number;
  question_id?: string;
  selected_option?: string;
  selected_index?: number;
}

export class SubmitPostMiniDto {
  @IsOptional()
  @IsString()
  session_id?: string;

  @IsString({ message: 'ID lượt làm bài Post-mini test phải là chuỗi' })
  @IsOptional()
  post_mini_attempt_id?: string;

  @IsInt({ message: 'Điểm số đạt được phải là số nguyên' })
  @Min(0, { message: 'Điểm số tối thiểu là 0' })
  @IsOptional()
  score?: number;

  @IsInt()
  @IsOptional()
  order_index?: number;

  @IsInt()
  @IsOptional()
  correct_count?: number;

  @IsInt()
  @IsOptional()
  total_questions?: number;

  @IsArray({ message: 'Danh sách đáp án phải là mảng' })
  @IsOptional()
  answers?: SubmittedPostMiniAnswerItem[];
}
