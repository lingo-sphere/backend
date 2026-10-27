// DTO nộp kết quả bài kiểm tra Challenge Test đầu chương học.

import { IsArray, IsInt, IsOptional, IsString, Min } from 'class-validator';

export interface SubmittedAnswerItem {
  question_index?: number;
  question_id?: string;
  selected_option?: string;
  selected_index?: number;
}

export class SubmitChallengeDto {
  @IsOptional()
  @IsString()
  session_id?: string;

  @IsString({ message: 'ID lượt làm bài thi Challenge phải là chuỗi' })
  @IsOptional()
  challenge_attempt_id?: string;

  @IsInt({ message: 'Điểm số đạt được phải là số nguyên' })
  @Min(0, { message: 'Điểm số tối thiểu là 0' })
  @IsOptional()
  score?: number;

  @IsInt({ message: 'Điểm chuẩn để vượt qua phải là số nguyên' })
  @Min(0, { message: 'Điểm chuẩn tối thiểu là 0' })
  @IsOptional()
  passing_score?: number;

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
  answers?: SubmittedAnswerItem[];
}
