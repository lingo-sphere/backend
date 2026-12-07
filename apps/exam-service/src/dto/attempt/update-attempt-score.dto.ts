// DTO cho phép Admin cập nhật điểm bài thi TOEIC và lời nhận xét của giảng viên.

import { IsBoolean, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';

export class UpdateAttemptScoreDto {
  @IsOptional()
  @IsNumber({}, { message: 'total_scaled_score phải là số' })
  @Min(0, { message: 'Điểm tổng không được nhỏ hơn 0' })
  @Max(990, { message: 'Điểm tổng không được vượt quá 990' })
  total_scaled_score?: number;

  @IsOptional()
  @IsNumber({}, { message: 'listening_scaled_score phải là số' })
  @Min(0, { message: 'Điểm nghe không được nhỏ hơn 0' })
  @Max(495, { message: 'Điểm nghe không được vượt quá 495' })
  listening_scaled_score?: number;

  @IsOptional()
  @IsNumber({}, { message: 'reading_scaled_score phải là số' })
  @Min(0, { message: 'Điểm đọc không được nhỏ hơn 0' })
  @Max(495, { message: 'Điểm đọc không được vượt quá 495' })
  reading_scaled_score?: number;

  @IsOptional()
  @IsNumber({}, { message: 'speaking_scaled_score phải là số' })
  @Min(0, { message: 'Điểm nói không được nhỏ hơn 0' })
  @Max(200, { message: 'Điểm nói không được vượt quá 200' })
  speaking_scaled_score?: number;

  @IsOptional()
  @IsNumber({}, { message: 'writing_scaled_score phải là số' })
  @Min(0, { message: 'Điểm viết không được nhỏ hơn 0' })
  @Max(200, { message: 'Điểm viết không được vượt quá 200' })
  writing_scaled_score?: number;

  @IsOptional()
  @IsString({ message: 'teacher_feedback phải là chuỗi ký tự' })
  teacher_feedback?: string;

  @IsOptional()
  @IsBoolean({ message: 'send_email phải là giá trị boolean' })
  send_email?: boolean;
}
