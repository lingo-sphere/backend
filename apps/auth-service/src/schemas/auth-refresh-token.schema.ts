/**
 * @file auth-refresh-token.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể auth-refresh-token
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';

export type AuthRefreshTokenDocument = AuthRefreshToken & Document;

@Schema({
  collection: 'auth_refresh_tokens',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class AuthRefreshToken {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'AuthAccount', index: true })
  account_id: string;

  @Prop({ required: true })
  token_hash: string;

  @Prop({ required: false })
  device_info: string;

  @Prop({ required: false })
  ip_address: string;

  @Prop({ default: false })
  is_revoked: boolean;

  @Prop({ required: true, index: true })
  expires_at: Date;
}

export const AuthRefreshTokenSchema = SchemaFactory.createForClass(AuthRefreshToken);
AuthRefreshTokenSchema.index({ expires_at: 1 }, { expireAfterSeconds: 86400 });
