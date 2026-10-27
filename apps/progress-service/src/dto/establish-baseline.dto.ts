/**
 * @file establish-baseline.dto.ts
 * @description DTO thiết lập điểm nền tảng (Baseline Score) cho học viên
 */

import { IsEnum, IsInt, IsMongoId, IsNotEmpty, IsObject, IsOptional, Max, Min } from 'class-validator';
import { BaselineSource } from '@apps/progress-service/src/schemas/user-course-progress.schema';

export class EstablishBaselineDto {
  @IsOptional()
  @IsMongoId()
  attempt_id?: string;
  @IsEnum(BaselineSource, { message: 'Nguồn Baseline không hợp lệ (PRE_TEST_4K, PRE_TEST_2K, SELF_DECLARED, POST_MINI_CH1)' })
  @IsNotEmpty({ message: 'Nguồn Baseline không được để trống' })
  baseline_source: BaselineSource;

  @IsOptional()
  @IsInt({ message: 'Điểm số Baseline phải là số nguyên' })
  @Min(0, { message: 'Điểm số Baseline tối thiểu là 0' })
  @Max(990, { message: 'Điểm số Baseline tối đa là 990' })
  @IsNotEmpty({ message: 'Điểm số Baseline không được để trống' })
  baseline_score?: number;

  @IsObject({ message: 'Chi tiết điểm từng kỹ năng phải là Object' })
  @IsOptional()
  baseline_skills?: Record<string, number>;
}
