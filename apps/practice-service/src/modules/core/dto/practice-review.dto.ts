// DTO định nghĩa tham số truy vấn và cập nhật phúc khảo bài luyện tập.

import { TeacherGradingInput } from '@libs/common/src/utils/teacher-grading.util';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class RequestPracticeReviewDto {
  @IsString() @MinLength(10) @MaxLength(2000) reason: string;
}
export class DecidePracticeReviewDto {
  @IsOptional() @IsObject() teacher_grading?: TeacherGradingInput;
  @IsInt() @Min(0) expected_revision: number;
  @IsIn(['KEEP', 'ADJUST']) decision: 'KEEP' | 'ADJUST';
  @IsOptional() @IsNumber() @Min(0) @Max(100) score?: number;
  @IsString() @MinLength(10) @MaxLength(5000) feedback: string;
}
export class PracticeReviewQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 20;
  @IsOptional()
  @IsIn(['ALL', 'REQUESTED', 'RESOLVED', 'NONE', 'FAILED'])
  status = 'ALL';
  @IsOptional() @IsString() @MaxLength(120) search?: string;
  @IsOptional() @IsString() @MaxLength(100) exercise_type?: string;
  @IsOptional() @IsIn(['PRACTICAL', 'TOEIC']) standard?: string;
  @IsOptional() @IsString() from_date?: string;
  @IsOptional() @IsString() to_date?: string;
}
