/**
 * @file user-subscription.dto.ts
 * @description DTO đăng ký và kích hoạt gói thành viên của người dùng
 */

import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { BillingCycle } from '@apps/user-service/src/schemas/user-subscription.schema';

export class SubscribePlanDto {
  @IsNotEmpty({ message: 'plan_slug không được để trống' })
  @IsString()
  plan_slug: string;

  @IsNotEmpty()
  @IsEnum(BillingCycle)
  billing_cycle: string;

  @IsOptional()
  @IsString()
  payment_method?: string;

  @IsOptional()
  @IsString()
  payment_id?: string;
}

export class CancelSubscriptionDto {
  @IsOptional()
  @IsString()
  reason?: string;
}
