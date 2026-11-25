// Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể thẻ giảm giá của học viên.
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type UserVoucherDocument = UserVoucher & Document;
export type UserVoucherModel = SoftDeleteModel<UserVoucherDocument>;

export enum UserVoucherStatus {
  AVAILABLE = 'AVAILABLE',
  USED = 'USED',
  EXPIRED = 'EXPIRED',
}

export enum UserVoucherSource {
  REGISTRATION = 'REGISTRATION',
  STREAK = 'STREAK',
  ADMIN = 'ADMIN',
}

@Schema({
  collection: 'user_vouchers',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class UserVoucher {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, unique: true, index: true })
  code: string;

  @Prop({ required: true })
  title: string;

  @Prop({ required: true })
  description: string;

  @Prop({ required: true, min: 1, max: 100 })
  discount_percent: number;

  @Prop({ required: true, enum: UserVoucherStatus, default: UserVoucherStatus.AVAILABLE, index: true })
  status: UserVoucherStatus;

  @Prop({ type: [String], default: ['COURSE', 'SUBSCRIPTION'] })
  applicable_to: string[];

  @Prop({ required: true, enum: UserVoucherSource, default: UserVoucherSource.REGISTRATION })
  source: UserVoucherSource;

  @Prop({ required: false })
  milestone_streak?: number;

  @Prop({ required: true, index: true })
  expires_at: Date;

  @Prop({ required: false })
  used_at?: Date;

  @Prop({ required: false })
  used_in_order_code?: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const UserVoucherSchema = SchemaFactory.createForClass(UserVoucher);
UserVoucherSchema.plugin(softDeletePlugin);
UserVoucherSchema.index({ user_id: 1, status: 1 });
UserVoucherSchema.index({ user_id: 1, source: 1, milestone_streak: 1 });
