/**
 * @file submit-challenge.dto.ts
 * @description DTO nộp kết quả bài kiểm tra Challenge Test giữa kỳ
 */

import { IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';

export class SubmitChallengeDto {
  @IsString({ message: 'ID lượt làm bài thi Challenge phải là chuỗi' })
  @IsOptional()
  challenge_attempt_id?: string;

  @IsInt({ message: 'Điểm số đạt được phải là số nguyên' })
  @Min(0, { message: 'Điểm số tối thiểu là 0' })
  @IsNotEmpty({ message: 'Điểm số không được để trống' })
  score: number;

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
}
