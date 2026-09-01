/**
 * @file auth-audit-log.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể auth-audit-log
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';

export type AuthAuditLogDocument = AuthAuditLog & Document;

export enum AuthAuditAction {
  REGISTER = 'REGISTER',
  LOGIN_SUCCESS = 'LOGIN_SUCCESS',
  LOGIN_FAILED = 'LOGIN_FAILED',
  PASSWORD_CHANGE = 'PASSWORD_CHANGE',
  FORGOT_PASSWORD_REQUEST = 'FORGOT_PASSWORD_REQUEST',
  PASSWORD_RESET_SUCCESS = 'PASSWORD_RESET_SUCCESS',
  LOGOUT = 'LOGOUT',
}

@Schema({
  collection: 'auth_audit_logs',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class AuthAuditLog {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'AuthAccount', index: true })
  account_id: string;

  @Prop({ required: true, enum: AuthAuditAction })
  action: string;

  @Prop({ required: false })
  ip_address: string;

  @Prop({ required: false })
  user_agent: string;
}

export const AuthAuditLogSchema = SchemaFactory.createForClass(AuthAuditLog);
