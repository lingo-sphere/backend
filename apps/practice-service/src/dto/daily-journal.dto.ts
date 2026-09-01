/**
 * @file daily-journal.dto.ts
 * @description DTO nhật ký học tập và phản xạ tiếng Anh hàng ngày
 */

import { IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';

export class SubmitDailyJournalDto {
  @IsString({ message: 'Chủ đề nhật ký phải là chuỗi' })
  @IsNotEmpty({ message: 'Chủ đề nhật ký không được để trống' })
  prompt_theme: string;

  @IsString({ message: 'Câu hỏi gợi mở phải là chuỗi' })
  @IsOptional()
  prompt_question?: string;

  @IsString({ message: 'Nội dung bài viết nhật ký phải là chuỗi' })
  @IsNotEmpty({ message: 'Nội dung bài viết nhật ký không được để trống' })
  content: string;

  @IsInt({ message: 'Thời gian viết phải là số nguyên (giây)' })
  @Min(0, { message: 'Thời gian viết không được nhỏ hơn 0' })
  @IsOptional()
  writing_time_seconds?: number;
}
