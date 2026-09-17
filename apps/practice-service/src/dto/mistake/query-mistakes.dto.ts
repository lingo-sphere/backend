// DTO định nghĩa truy vấn danh sách câu sai trong sổ tay câu sai của học viên

import { IsBoolean, IsEnum, IsNumber, IsOptional, IsString } from 'class-validator';
import { Type } from 'class-transformer';
import { MistakeStatus } from '@apps/practice-service/src/schemas/user-mistake.schema';

export class QueryMistakesDto {
  @IsOptional()
  @IsEnum(MistakeStatus, { message: 'Trạng thái câu sai không hợp lệ' })
  status?: string;

  @IsOptional()
  @IsString()
  tag?: string;

  @IsOptional()
  @IsBoolean()
  @Type(() => Boolean)
  is_due?: boolean;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  page?: number = 1;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  limit?: number = 20;
}
