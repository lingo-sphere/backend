/**
 * @file payment-order.dto.ts
 * @description DTO xử lý tạo và xác nhận đơn hàng thanh toán gói học
 */

import { IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';
import { BillingCycle } from '@apps/user-service/src/schemas/user-subscription.schema';

export class CreatePaymentOrderDto {
  @IsOptional()
  @IsString()
  plan_slug?: string;

  @IsOptional()
  @IsString()
  billing_cycle?: string;

  @IsOptional()
  @IsNumber()
  amount?: number;

  @IsOptional()
  @IsString()
  order_type?: 'SUBSCRIPTION' | 'COURSE';

  @IsOptional()
  course_ids?: string[];
}

export class SePayWebhookDto {
  @IsOptional()
  id?: number | string;

  @IsOptional()
  @IsString()
  gateway?: string;

  @IsOptional()
  @IsString()
  transactionDate?: string;

  @IsOptional()
  @IsString()
  accountNumber?: string;

  @IsOptional()
  @IsString()
  code?: string;

  @IsNotEmpty()
  @IsString()
  content: string;

  @IsNotEmpty()
  @IsString()
  transferType: string;

  @IsNotEmpty()
  @IsNumber()
  transferAmount: number;

  @IsOptional()
  @IsNumber()
  accumulated?: number;

  @IsOptional()
  @IsString()
  subAccount?: string;

  @IsOptional()
  @IsString()
  referenceCode?: string;

  @IsOptional()
  @IsString()
  description?: string;
}
