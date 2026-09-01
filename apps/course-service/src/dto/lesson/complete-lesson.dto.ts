import { IsNumber, IsOptional } from 'class-validator';

export class CompleteLessonDto {
  @IsOptional()
  @IsNumber()
  time_spent_seconds?: number;
}
