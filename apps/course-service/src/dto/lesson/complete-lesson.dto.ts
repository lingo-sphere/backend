/**
 * @file complete-lesson.dto.ts
 * @description DTO gửi thông tin hoàn thành bài học và thời gian học
 */

import { IsNumber, IsOptional } from 'class-validator';

export class CompleteLessonDto {
  @IsOptional()
  @IsNumber()
  time_spent_seconds?: number;
}
