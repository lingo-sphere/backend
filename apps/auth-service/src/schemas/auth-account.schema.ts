/**
 * @file auth-account.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể auth-account
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type AuthAccountDocument = AuthAccount & Document;

export enum AuthProvider {
  LOCAL = 'LOCAL',
  GOOGLE = 'GOOGLE',
  FACEBOOK = 'FACEBOOK',
}

export enum UserRole {
  STUDENT = 'STUDENT',
  INSTRUCTOR = 'INSTRUCTOR',
  ADMIN = 'ADMIN',
}

export enum AccountStatus {
  ACTIVE = 'ACTIVE',
  BLOCKED = 'BLOCKED',
  // Học viên tự xóa tài khoản: dữ liệu được giữ nguyên, Quản trị viên có thể khôi phục
  DELETED = 'DELETED',
}

@Schema({
  collection: 'auth_accounts',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class AuthAccount {
  @Prop({ required: true, unique: true, index: true })
  user_id: string;

  @Prop({ required: true, unique: true, lowercase: true, trim: true })
  email: string;

  @Prop({ required: false })
  full_name?: string;

  @Prop({ required: false })
  password_hash: string;

  @Prop({ required: true, enum: AuthProvider, default: AuthProvider.LOCAL })
  provider: string;

  @Prop({ required: false })
  provider_id: string;

  @Prop({ required: true, default: 'STUDENT', index: true })
  role: string;

  @Prop({ required: false, type: String, index: true })
  role_id?: string;

  @Prop({ required: true, enum: AccountStatus, default: AccountStatus.ACTIVE })
  status: string;

  @Prop({ required: false, type: Date, default: null })
  deleted_at?: Date | null;

  @Prop({ default: false })
  is_two_factor_enabled: boolean;

  @Prop({ required: false })
  two_factor_secret: string;

  @Prop({ required: false })
  last_login_at: Date;

  @Prop({ required: false })
  last_login_ip: string;
}

export const AuthAccountSchema = SchemaFactory.createForClass(AuthAccount);

AuthAccountSchema.index({ email: 1, provider: 1 }, { unique: true });
