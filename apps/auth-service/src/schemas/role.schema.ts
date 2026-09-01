/**
 * @file role.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể role
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import mongoose, { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';
import { Permission } from '@apps/auth-service/src/schemas/permission.schema';

export type RoleDocument = Role & Document;
export type RoleModel = SoftDeleteModel<RoleDocument>;

@Schema({
  collection: 'roles',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class Role {
  @Prop({ required: true, unique: true, uppercase: true, trim: true, index: true })
  name: string;

  @Prop({ required: false })
  description?: string;

  @Prop({ default: true, index: true })
  is_active: boolean;

  @Prop({ type: [{ type: mongoose.Schema.Types.ObjectId, ref: Permission.name }], default: [] })
  permissions: Permission[] | string[];

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const RoleSchema = SchemaFactory.createForClass(Role);
RoleSchema.plugin(softDeletePlugin);
