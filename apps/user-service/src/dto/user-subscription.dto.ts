import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { BillingCycle } from '@apps/user-service/src/schemas/user-subscription.schema';

export class SubscribePlanDto {
  @IsNotEmpty({ message: 'plan_slug không được để trống' })
  @IsString()
  plan_slug: string; // free, basic, premium, premium_plus

  @IsNotEmpty()
  @IsEnum(BillingCycle)
  billing_cycle: string; // MONTHLY, QUARTERLY, SEMI_ANNUAL, YEARLY, LIFETIME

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
