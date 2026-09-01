/**
 * @file update-gamification.dto.ts
 * @description DTO cập nhật điểm kinh nghiệm (XP), chuỗi ngày học (streak) và huy hiệu
 */

import { IsEnum, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { XpSourceType } from '@apps/user-service/src/schemas/user-xp-log.schema';

export class AddXpDto {
  @IsInt({ message: 'Số điểm XP phải là số nguyên' })
  @Min(1, { message: 'Số điểm XP cộng thêm phải lớn hơn hoặc bằng 1' })
  xp_amount?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  amount?: number;

  @IsOptional()
  @IsEnum(XpSourceType)
  source?: XpSourceType;

  @IsOptional()
  @IsString()
  source_id?: string;

  @IsOptional()
  @IsString()
  description?: string;
}

export class AddGemsDto {
  @IsInt({ message: 'Số đá quý (Gems) phải là số nguyên' })
  @Min(1, { message: 'Số đá quý cộng thêm phải lớn hơn hoặc bằng 1' })
  gems_amount: number;
}
