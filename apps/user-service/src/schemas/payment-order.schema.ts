// Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể payment-order
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type PaymentOrderDocument = PaymentOrder & Document;
export type PaymentOrderModel = SoftDeleteModel<PaymentOrderDocument>;

export enum PaymentOrderStatus {
  PENDING = 'PENDING',
  PAID = 'PAID',
  UNDERPAID = 'UNDERPAID',
  EXPIRED = 'EXPIRED',
  CANCELLED = 'CANCELLED',
}

@Schema({
  collection: 'payment_orders',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class PaymentOrder {
  @Prop({ required: true, unique: true, index: true })
  order_code: string;

  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, default: 'premium' })
  plan_slug: string;

  @Prop({ required: true, default: 'YEARLY' })
  billing_cycle: string;

  @Prop({ required: true, default: 'SUBSCRIPTION' })
  order_type: 'SUBSCRIPTION' | 'COURSE';

  @Prop({ type: [String], default: [] })
  course_ids: string[];

  @Prop({ required: true })
  amount: number;

  @Prop({ required: false, default: 0 })
  received_amount?: number;

  @Prop({ required: false })
  remaining_amount?: number;

  @Prop({ required: true, enum: PaymentOrderStatus, default: PaymentOrderStatus.PENDING, index: true })
  status: PaymentOrderStatus;

  @Prop({ required: true })
  qr_url: string;

  @Prop({ required: true, type: Object })
  bank_info: {
    bank_name: string;
    bank_code: string;
    account_number: string;
    account_name: string;
  };

  @Prop({ required: false })
  transaction_id?: string;

  @Prop({ required: false })
  paid_at?: Date;

  @Prop({ required: true })
  expires_at: Date;

  @Prop({ type: Object, default: {} })
  raw_payload?: Record<string, unknown>;

  @Prop({
    type: [
      {
        transaction_id: String,
        amount: Number,
        received_at: Date,
        payload: Object,
      },
    ],
    default: [],
  })
  reconciliation_transfers?: Array<{
    transaction_id: string;
    amount: number;
    received_at: Date;
    payload: Record<string, unknown>;
  }>;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const PaymentOrderSchema = SchemaFactory.createForClass(PaymentOrder);
PaymentOrderSchema.plugin(softDeletePlugin);
